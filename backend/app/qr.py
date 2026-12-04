"""QR codes for site spots. A QR holds a link to the app, e.g.
https://turnip.example/scan/<code>; the app reads the code from the link's path."""
import io

import segno
from fastapi import Request

SCAN_PATH = "/scan/"


def _forwarded(request: Request, header: str, fallback: str) -> str:
    """First value of an X-Forwarded-* header, or the fallback when it's missing."""
    value = request.headers.get(header, "").split(",")[0].strip()
    return value or fallback


def scan_url(request: Request, code: str) -> str:
    """The link a spot's QR code holds, on the address the browser used.

    The API sits behind a proxy (Vite in dev, nginx in production) that talks
    to it over plain http, so the browser's scheme and host come from the
    X-Forwarded-Proto/Host headers the proxy adds. The link only points people
    at the app; scanning it in the app needs a signed-in user anyway.
    """
    scheme = _forwarded(request, "x-forwarded-proto", request.url.scheme)
    host = _forwarded(request, "x-forwarded-host", request.headers.get("host", ""))
    return f"{scheme}://{host}{SCAN_PATH}{code}"


def qr_svg(data: str, scale: int = 8, fixed_size: bool = True) -> str:
    """The QR code for `data` as an SVG document. Error level M survives
    some dirt or scratches on a printed code.

    fixed_size=False leaves out width/height and keeps only the viewBox, so CSS
    can scale the code to any size. With a fixed size, CSS that makes the SVG
    smaller crops the code instead of scaling it, and a cropped QR can't be read.
    """
    buffer = io.BytesIO()
    segno.make(data, error="m").save(
        buffer,
        kind="svg",
        scale=scale,
        border=4,
        xmldecl=False,
        svgns=True,
        omitsize=not fixed_size,
    )
    return buffer.getvalue().decode()
