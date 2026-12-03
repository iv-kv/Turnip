"""File storage for photos and voice notes, in an S3-compatible bucket.

This is the only module that talks to S3. Locally that's the RustFS container;
in production it can be any S3 service (AWS S3, Cloudflare R2, ...) just by
changing the S3_* environment variables. Files are never public: the API checks
who is asking and streams them through the backend.
"""
from collections.abc import Iterator
from dataclasses import dataclass
from typing import BinaryIO

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

from app.config import settings

_client = boto3.client(
    "s3",
    endpoint_url=settings.s3_endpoint_url,
    aws_access_key_id=settings.s3_access_key,
    aws_secret_access_key=settings.s3_secret_key,
    region_name=settings.s3_region,
    config=Config(
        # http://storage:9000/bucket/key instead of http://bucket.storage:9000/key
        s3={"addressing_style": "path"},
        # Only add checksums when S3 requires them: works with every S3-compatible server.
        request_checksum_calculation="when_required",
        response_checksum_validation="when_required",
        retries={"max_attempts": 3},
    ),
)

CHUNK_SIZE = 64 * 1024  # stream files to the client in 64 KB pieces


class FileNotFound(Exception):
    """The key does not exist in the bucket."""


class InvalidRange(Exception):
    """The requested byte range is outside the file (HTTP 416)."""


@dataclass
class StoredFile:
    """A file read from storage, ready to stream to the client."""

    chunks: Iterator[bytes]
    content_type: str
    content_length: int
    # Set when only part of the file was requested, e.g. "bytes 0-1023/52000".
    content_range: str | None = None


def ensure_bucket() -> None:
    """Create the bucket if it doesn't exist yet. Called once at startup."""
    try:
        _client.head_bucket(Bucket=settings.s3_bucket)
    except ClientError as error:
        if error.response["Error"]["Code"] not in ("404", "NoSuchBucket"):
            raise
        _client.create_bucket(Bucket=settings.s3_bucket)


def check() -> None:
    """Raise if the bucket can't be reached. Used by the health check."""
    _client.head_bucket(Bucket=settings.s3_bucket)


def put_file(key: str, data: BinaryIO, content_type: str) -> None:
    """Store a file under `key`, overwriting any file already there."""
    _client.upload_fileobj(
        data, settings.s3_bucket, key, ExtraArgs={"ContentType": content_type}
    )


def get_file(key: str, byte_range: str | None = None) -> StoredFile:
    """Open a file for streaming. `byte_range` is an HTTP Range header, e.g. "bytes=0-".

    Media players (iPhone Safari in particular) ask for parts of audio files,
    so the range is passed straight on to S3.
    """
    args = {"Bucket": settings.s3_bucket, "Key": key}
    if byte_range:
        args["Range"] = byte_range
    try:
        response = _client.get_object(**args)
    except ClientError as error:
        code = error.response["Error"]["Code"]
        if code in ("NoSuchKey", "404"):
            raise FileNotFound(key) from error
        if code == "InvalidRange":
            raise InvalidRange(byte_range) from error
        raise

    return StoredFile(
        chunks=response["Body"].iter_chunks(CHUNK_SIZE),
        content_type=response.get("ContentType", "application/octet-stream"),
        content_length=response["ContentLength"],
        content_range=response.get("ContentRange"),
    )


def delete_file(key: str) -> None:
    """Delete a file. Deleting a key that doesn't exist is not an error."""
    _client.delete_object(Bucket=settings.s3_bucket, Key=key)
