"""Types for the Unfolding Scenario Block"""

from enum import Enum
from typing import Annotated, Literal, get_args

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    StringConstraints,
    field_validator,
)
from pydantic_core import PydanticCustomError

from .utils import is_blank_html, sanitise_simple_html_body

# Content limits. These are enforced here so every writer shares one source of
# truth; the studio editor mirrors them as affordances (it offers "Add scenario
# (max 5)" and disables deleting the last option).
MIN_SCENARIOS = 1
MAX_SCENARIOS = 5
MIN_OPTIONS = 1

# Background colours the theme ships. The tokens live in the frontend registry
# (`variants.ts`); only the ids are needed here, to reject unknown values.
ColourVariantId = Literal["primary-navy", "primary-blue", "primary-lake"]
# A block always has a palette. Mirrored by `DEFAULT_COLOUR_PALETTE_ID` in the
# frontend's `palettes.ts`.
DEFAULT_COLOUR_VARIANT: ColourVariantId = "primary-navy"


def resolve_colour_variant(value: object) -> ColourVariantId:
    """
    The palette to show for a stored value: the value itself when the theme
    ships it, otherwise the default. Covers blocks saved before palettes existed
    (no value) and ids the theme has since dropped.
    """
    if value in get_args(ColourVariantId):
        return value  # type: ignore[return-value]
    return DEFAULT_COLOUR_VARIANT


def reject_blank_html(value: str) -> str:
    """Reject rich text that would render as nothing once sanitised."""
    if is_blank_html(value):
        raise PydanticCustomError("blank_html", "Body must contain text")
    return value


# Body copy: sanitise first, then assert the result still says something.
HtmlBody = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1),
    AfterValidator(sanitise_simple_html_body),
    AfterValidator(reject_blank_html),
]


class InteractionType(Enum):
    # Users only need to select a single option in a scenario to continue.
    # They may change their mind though, and click as many as they like.
    # With this type, authors have the option to display an outcome that shows which options the user locked in.
    SelectOne = "SelectOne"

    # Users must click through all options before they can continue in each scenario.
    # Only a general outcome will be displayed.
    Explore = "Explore"


class FeedbackType(Enum):
    Correct = "Correct"
    Incorrect = "Incorrect"
    Warning = "Warning"


class Outcome(BaseModel):
    """
    An optional "outcomes" slide at the end of scenarios.
    """

    model_config = ConfigDict(use_enum_values=True, extra="forbid")

    heading: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
    description: HtmlBody
    displaySelectedOptions: bool

    def searchable_text(self) -> str:
        """Learner-visible text for search indexing."""
        return f"{self.heading} {self.description}"


class Option(BaseModel):
    """
    Options presented in a scenario.
    """

    model_config = ConfigDict(use_enum_values=True, extra="forbid")

    value: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
    feedback: str
    type: FeedbackType

    def searchable_text(self) -> str:
        """Learner-visible text for search indexing."""
        return f"{self.value} {self.feedback}"


class Scenario(BaseModel):
    """
    Scenario presented as an interactive slide.
    """

    model_config = ConfigDict(use_enum_values=True, extra="forbid")

    heading: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
    description: HtmlBody
    instructionTitle: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1)
    ]
    instructionDescription: HtmlBody
    prompt: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
    options: list[Option]

    @field_validator("options")
    @classmethod
    def validate_option_count(cls, value: list[Option]) -> list[Option]:
        """
        Keep at least one option per scenario.

        Done in a validator rather than with ``Field(min_length=...)`` so the
        generated JSON schema keeps ``Option[]``: the studio editor has to be
        able to hold an empty list in form state while an option is added.
        """
        if len(value) < MIN_OPTIONS:
            raise PydanticCustomError(
                "min_items", "At least %(min)s option is required", {"min": MIN_OPTIONS}
            )
        return value

    def searchable_text(self) -> str:
        """Learner-visible text for search indexing."""
        return " ".join(
            [
                self.heading,
                self.description,
                self.instructionTitle,
                self.instructionDescription,
                self.prompt,
                *[option.searchable_text() for option in self.options],
            ]
        )


class Introduction(BaseModel):
    """
    Introduction content that's presented by default by the XBlock.
    """

    model_config = ConfigDict(use_enum_values=True, extra="forbid")

    heading: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
    description: HtmlBody
    imageURL: str

    def searchable_text(self) -> str:
        """Learner-visible text for search indexing."""
        return " ".join([self.heading, self.description])


class ScenarioData(BaseModel):
    """
    All the learner-facing content of the Unfolding Scenario block.
    """

    model_config = ConfigDict(use_enum_values=True, extra="forbid")

    name: str
    introduction: Introduction
    scenarios: list[Scenario]
    outcome: Outcome
    interactionType: InteractionType
    colorVariant: ColourVariantId = DEFAULT_COLOUR_VARIANT

    @field_validator("colorVariant", mode="before")
    @classmethod
    def default_colour_variant(cls, value: object) -> object:
        """
        No palette means the default one, so a block is never saved without
        colours.
        """
        return DEFAULT_COLOUR_VARIANT if value is None else value

    @field_validator("scenarios")
    @classmethod
    def validate_scenario_count(cls, value: list[Scenario]) -> list[Scenario]:
        """Enforce the scenario count."""
        if len(value) < MIN_SCENARIOS:
            raise PydanticCustomError(
                "min_items",
                "At least %(min)s scenario is required",
                {"min": MIN_SCENARIOS},
            )
        if len(value) > MAX_SCENARIOS:
            raise PydanticCustomError(
                "max_items",
                "At most %(max)s scenarios are allowed",
                {"max": MAX_SCENARIOS},
            )
        return value

    def searchable_text(self) -> str:
        """
        Learner visible text for the search index.
        """
        parts = [
            self.introduction.searchable_text(),
            self.outcome.searchable_text() if self.outcome else "",
        ]
        for scenario in self.scenarios:
            parts.append(scenario.searchable_text())
        return " ".join(parts)


class Data(BaseModel):
    """
    Full payload sent by the studio editor when saving the block.
    """

    model_config = ConfigDict(use_enum_values=True, extra="forbid")

    displayName: str
    scenarioData: ScenarioData
