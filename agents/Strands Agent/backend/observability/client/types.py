"""Type definitions for observability primitives.

These types mirror Langfuse's observation model and provide
type-safe interfaces for all observation operations.
"""

from typing import Literal, Union, Dict, Any

# Type alias for observation types
ObservationType = Literal["span", "generation", "event", "tool"]

# Type alias for score data types
ScoreDataType = Literal["NUMERIC", "BOOLEAN", "CATEGORICAL"]

# Type alias for error levels
ErrorLevel = Literal["ERROR", "WARN", "INFO", "DEBUG"]
