"""Contract-format API errors: {"error": {"code", "message_hi", "message_en"}}."""
from __future__ import annotations

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

# code -> (status, message_hi, message_en)
MESSAGES: dict[str, tuple[int, str, str]] = {
    "child_not_found": (404, "यह बच्चा नहीं मिला।", "Child not found."),
    "auth_required": (401, "कृपया पहले लॉग इन कीजिए।", "Please log in first."),
    "login_failed": (401, "फ़ोन/ईमेल या पासवर्ड सही नहीं है।", "Wrong email/phone or password."),
    "login_taken": (409, "इस फ़ोन/ईमेल से खाता पहले से बना है। लॉग इन कीजिए।", "An account with this email/phone already exists."),
    "login_invalid": (422, "सही ईमेल या 10 अंकों का फ़ोन नंबर लिखिए।", "Enter a valid email or a 10-digit phone number."),
    "login_throttled": (429, "बहुत बार गलत पासवर्ड। 10 मिनट बाद फिर कोशिश कीजिए।", "Too many attempts. Try again in 10 minutes."),
    "story_invalid": (422, "यह कहानी नियमों पर खरी नहीं उतरी। दूसरी कहानी बनाते हैं।", "The generated story did not pass the checks (script, length, practice words, safe words)."),
    "tts_unavailable": (503, "आवाज़ अभी नहीं बन पाई।", "Speech is not available right now."),
    "attempt_not_found": (404, "यह नतीजा नहीं मिला।", "Attempt not found."),
    "word_invalid": (422, "यह शब्द सही नहीं है।", "Invalid practice word."),
    "BUSY": (503, "अभी बहुत बच्चे पढ़ रहे हैं। थोड़ी देर में फिर कोशिश कीजिए।", "Too many readers right now. Please try again shortly."),
    "passage_not_found": (404, "यह कहानी नहीं मिली।", "Passage not found."),
    "audio_too_large": (400, "रिकॉर्डिंग बहुत बड़ी है। थोड़ी छोटी रिकॉर्डिंग कीजिए।", "Audio file is too large."),
    "audio_too_long": (400, "रिकॉर्डिंग बहुत लंबी है। थोड़ी छोटी रिकॉर्डिंग कीजिए।", "Audio is too long."),
    "audio_invalid": (400, "रिकॉर्डिंग समझ नहीं आई। फिर से कोशिश कीजिए।", "Audio could not be decoded."),
    "no_speech": (400, "रिकॉर्डिंग में कोई आवाज़ नहीं मिली। फिर से कोशिश कीजिए।", "Audio has zero length."),
    "asr_loading": (503, "आवाज़ पहचानने वाला अभी तैयार हो रहा है। थोड़ी देर में फिर कोशिश कीजिए।", "Speech recognition is still loading."),
    "asr_error": (503, "आवाज़ पहचानने में दिक्कत हुई। फिर से कोशिश कीजिए।", "Speech recognition failed."),
    "invalid_request": (422, "जानकारी सही नहीं है।", "Invalid request."),
    "not_found": (404, "यह पेज नहीं मिला।", "Not found."),
    "method_not_allowed": (405, "यह तरीका सही नहीं है।", "Method not allowed."),
    "internal_error": (500, "कुछ गड़बड़ हो गई। फिर से कोशिश कीजिए।", "Internal server error."),
}


class ApiError(Exception):
    """Raise anywhere in request handling to return a contract-format error."""

    def __init__(self, code: str, status_code: int | None = None,
                 message_hi: str | None = None, message_en: str | None = None):
        default = MESSAGES.get(code, (400, "कुछ गड़बड़ हो गई।", code))
        self.code = code
        self.status_code = status_code or default[0]
        self.message_hi = message_hi or default[1]
        self.message_en = message_en or default[2]
        super().__init__(f"{code}: {self.message_en}")


def error_response(code: str, status_code: int | None = None,
                   message_hi: str | None = None, message_en: str | None = None) -> JSONResponse:
    e = ApiError(code, status_code, message_hi, message_en)
    return JSONResponse(
        status_code=e.status_code,
        content={"error": {"code": e.code, "message_hi": e.message_hi, "message_en": e.message_en}},
    )


async def _api_error_handler(_: Request, exc: ApiError) -> JSONResponse:
    return error_response(exc.code, exc.status_code, exc.message_hi, exc.message_en)


_HTTP_CODES = {404: "not_found", 405: "method_not_allowed", 422: "invalid_request", 500: "internal_error"}


async def _http_error_handler(_: Request, exc: StarletteHTTPException) -> JSONResponse:
    code = _HTTP_CODES.get(exc.status_code, "http_error")
    detail = exc.detail if isinstance(exc.detail, str) else None
    resp = error_response(code, exc.status_code, message_en=detail if code == "http_error" else None)
    if exc.headers:
        resp.headers.update(exc.headers)
    return resp


async def _validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    parts = []
    for err in exc.errors()[:5]:
        loc = ".".join(str(x) for x in err.get("loc", ()) if x not in ("body", "query", "path"))
        parts.append(f"{loc}: {err.get('msg', 'invalid')}" if loc else str(err.get("msg", "invalid")))
    msg = "Invalid request" + (f" ({'; '.join(parts)})" if parts else "") + "."
    return error_response("invalid_request", 422, message_en=msg)


async def _unhandled_error_handler(_: Request, exc: Exception) -> JSONResponse:
    import logging

    logging.getLogger("padho.api").exception("Unhandled error: %s", exc)
    return error_response("internal_error", 500)


def install_error_handlers(app) -> None:
    app.add_exception_handler(ApiError, _api_error_handler)
    app.add_exception_handler(StarletteHTTPException, _http_error_handler)
    app.add_exception_handler(RequestValidationError, _validation_error_handler)
    app.add_exception_handler(Exception, _unhandled_error_handler)
