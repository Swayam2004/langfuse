"""Custom exceptions for observability errors."""


class ObservabilityError(Exception):
    """Base exception for observability errors."""

    def __init__(self, message: str):
        self.message = message
        super().__init__(self.message)


class PromptFormatError(ObservabilityError):
    """Raised when a prompt cannot be formatted correctly."""

    def __init__(self, message: str, prompt_name: str = ""):
        self.prompt_name = prompt_name
        super().__init__(f"{message}" + (f" (prompt: {prompt_name})" if prompt_name else ""))


class TracingError(ObservabilityError):
    """Raised when tracing operations fail."""

    def __init__(self, message: str, operation: str = ""):
        self.operation = operation
        super().__init__(f"{message}" + (f" (operation: {operation})" if operation else ""))
