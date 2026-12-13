"""PDX Voice + Automation — MCP server for Wyoming 1.7.0 voice services."""

from .wire import Decoder, WireError, decode_event, encode_event, PROTOCOL_VERSION
from .client import ClientError, WyomingClient

__version__ = "0.1.0"

__all__ = [
    "Decoder",
    "WireError",
    "decode_event",
    "encode_event",
    "PROTOCOL_VERSION",
    "ClientError",
    "WyomingClient",
    "__version__",
]
