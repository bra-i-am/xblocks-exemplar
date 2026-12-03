import copy
import re
from pathlib import Path
from typing import get_args

import pytest
from pydantic import ValidationError

from unfolding_scenario.types import (
    DEFAULT_COLOUR_VARIANT,
    MAX_SCENARIOS,
    ColourVariantId,
    Data,
    ScenarioData,
    resolve_colour_variant,
)

VALID_DATA = {
    "name": "Example Scenario",
    "introduction": {
        "heading": "Introduction",
        "description": "An introduction to the scenario.",
        "imageURL": "https://picsum.photos/200",
    },
    "scenarios": [
        {
            "heading": "Scenario 1",
            "description": "The first scenario.",
            "instructionTitle": "What you need to do",
            "instructionDescription": "Choose one of the options below.",
            "prompt": "What would you do next?",
            "options": [
                {"value": "Do this", "feedback": "Not quite.", "type": "Incorrect"},
                {
                    "value": "Do that",
                    "feedback": "That's right!",
                    "type": "Correct",
                },
            ],
        },
    ],
    "outcome": {
        "heading": "Outcome",
        "description": "You have completed all the scenarios.",
        "displaySelectedOptions": False,
    },
    "interactionType": "Explore",
    "colorVariant": "primary-navy",
}


def test_data_validation():
    """Basic test for data validation for the root pydantic model."""
    validated_data = ScenarioData(**VALID_DATA)

    # test the round trip from dictionary -> model -> dictionary
    assert validated_data.model_dump() == VALID_DATA


def test_data_validation_fail():
    """Extra inputs are rejected."""
    with pytest.raises(
        ValidationError,
        match=re.compile(
            r"^1 validation error for ScenarioData.*Extra inputs are not permitted .*'baz'.*$",
            re.DOTALL,
        ),
    ):
        ScenarioData(**VALID_DATA, foobar="baz")


def test_data_validation_fail_missing_answer_field():
    """Answers missing required fields are rejected."""
    with pytest.raises(ValidationError):
        ScenarioData(
            **{
                **VALID_DATA,
                "scenarios": [
                    {
                        **VALID_DATA["scenarios"][0],
                        "options": [{"value": "Do this", "icon": "placeholder"}],
                    }
                ],
            }
        )


def test_unfolding_scenario_fields_validation():
    """The full studio payload validates, including the background colour."""
    input_data = {
        "displayName": "test",
        "scenarioData": VALID_DATA,
    }

    validated_data = Data(**input_data)

    assert validated_data.displayName == "test"
    assert validated_data.scenarioData.model_dump() == VALID_DATA


def test_data_validation_required_field():
    """Required text fields must be non-empty (whitespace-only is rejected)."""
    with pytest.raises(
        ValidationError, match="String should have at least 1 character"
    ):
        ScenarioData(
            **{
                **VALID_DATA,
                "introduction": {
                    **VALID_DATA["introduction"],
                    "heading": "   ",
                },
            }
        )


def test_searchable_text():
    """All the learner-visible text is included in the search index text."""
    validated_data = ScenarioData(**VALID_DATA)

    text = validated_data.searchable_text()

    for expected in (
        "Introduction",
        "An introduction to the scenario.",
        "Scenario 1",
        "What would you do next?",
        "Do that",
        "That's right!",
        "Outcome",
        "You have completed all the scenarios.",
    ):
        assert expected in text


@pytest.mark.parametrize(
    "break_field",
    [
        "introduction.heading",
        "scenario.heading",
        "scenario.description",
        "scenario.instructionTitle",
        "scenario.instructionDescription",
        "scenario.prompt",
        "option.value",
        "outcome.heading",
        "outcome.description",
    ],
)
def test_required_fields_rejected(break_field):
    """Every required field rejects empty and whitespace-only input."""
    data = copy.deepcopy(VALID_DATA)
    scenario = data["scenarios"][0]
    targets = {
        "introduction.heading": data["introduction"],
        "scenario.heading": scenario,
        "scenario.description": scenario,
        "scenario.instructionTitle": scenario,
        "scenario.instructionDescription": scenario,
        "scenario.prompt": scenario,
        "option.value": scenario["options"][0],
        "outcome.heading": data["outcome"],
        "outcome.description": data["outcome"],
    }
    targets[break_field][break_field.split(".")[-1]] = "   "

    with pytest.raises(ValidationError) as excinfo:
        ScenarioData(**data)

    assert [error["type"] for error in excinfo.value.errors()] == ["string_too_short"]


@pytest.mark.parametrize(
    "blank",
    ["<p></p>", "<p><br></p>", "<p>&nbsp;</p>", "&nbsp;", "<p> </p>"],
)
def test_blank_rich_text_rejected(blank):
    """Rich text is rejected when it would render as nothing, before sanitising."""
    data = copy.deepcopy(VALID_DATA)
    data["introduction"]["description"] = blank

    with pytest.raises(ValidationError) as excinfo:
        ScenarioData(**data)

    assert excinfo.value.errors()[0]["type"] == "blank_html"
    assert excinfo.value.errors()[0]["loc"] == ("introduction", "description")


def test_rich_text_with_content_accepted():
    """Rich text keeps its sanitised markup, and counts as content."""
    data = copy.deepcopy(VALID_DATA)
    data["outcome"]["description"] = "<p><strong>Done</strong></p>"

    result = ScenarioData(**data)

    assert result.outcome.description == "<p><strong>Done</strong></p>"


@pytest.mark.parametrize("scenarios", [[], [1, 2, 3, 4, 5, 6]])
def test_scenario_count_limits(scenarios):
    """At least 1 and at most 5 scenarios are accepted."""
    data = copy.deepcopy(VALID_DATA)
    data["scenarios"] = [data["scenarios"][0] for _ in scenarios]

    with pytest.raises(ValidationError) as excinfo:
        ScenarioData(**data)

    assert excinfo.value.errors()[0]["type"] in {"min_items", "max_items"}
    assert excinfo.value.errors()[0]["loc"] == ("scenarios",)


def test_scenario_requires_an_option():
    """A scenario with no options is rejected."""
    data = copy.deepcopy(VALID_DATA)
    data["scenarios"][0]["options"] = []

    with pytest.raises(ValidationError) as excinfo:
        ScenarioData(**data)

    assert excinfo.value.errors()[0]["type"] == "min_items"
    assert excinfo.value.errors()[0]["loc"] == ("scenarios", 0, "options")


def test_unknown_color_variant_rejected():
    """Only the theme's background colours are accepted."""
    data = copy.deepcopy(VALID_DATA)
    data["colorVariant"] = "not-a-variant"

    with pytest.raises(ValidationError) as excinfo:
        ScenarioData(**data)

    assert excinfo.value.errors()[0]["type"] == "literal_error"
    assert excinfo.value.errors()[0]["loc"] == ("colorVariant",)


def test_color_variant_defaults_when_missing():
    """Blocks saved before background colours existed get the default palette."""
    data = copy.deepcopy(VALID_DATA)
    data.pop("colorVariant")

    assert ScenarioData(**data).colorVariant == DEFAULT_COLOUR_VARIANT


def test_color_variant_null_becomes_default():
    """A palette cannot be cleared: no value means the default one."""
    data = copy.deepcopy(VALID_DATA)
    data["colorVariant"] = None

    assert ScenarioData(**data).colorVariant == DEFAULT_COLOUR_VARIANT


@pytest.mark.parametrize(
    "stored, expected",
    [
        ("primary-lake", "primary-lake"),
        (None, DEFAULT_COLOUR_VARIANT),
        ("", DEFAULT_COLOUR_VARIANT),
        ("primary-retired", DEFAULT_COLOUR_VARIANT),
    ],
)
def test_resolve_colour_variant(stored, expected):
    """Shipped ids are kept; anything else shows the default palette."""
    assert resolve_colour_variant(stored) == expected


def test_color_variants_match_editor_registry():
    """The backend ids and the editor's palette classes cannot drift apart."""
    palettes_scss = (
        Path(__file__).resolve().parents[3]
        / "frontend/src/unfolding-scenario-block/palettes.scss"
    )
    if not palettes_scss.exists():
        pytest.skip("frontend sources are not available")

    # The class name is the contract: `us-palette-<id>` is what the editor applies.
    editor_ids = set(
        re.findall(r"\.us-palette-([a-z0-9-]+)", palettes_scss.read_text())
    )

    assert editor_ids == set(get_args(ColourVariantId))


def test_default_color_variant_matches_editor():
    """The backend's default palette and the editor's cannot drift apart."""
    palettes_ts = (
        Path(__file__).resolve().parents[3]
        / "frontend/src/unfolding-scenario-block/palettes.ts"
    )
    if not palettes_ts.exists():
        pytest.skip("frontend sources are not available")

    match = re.search(
        r"DEFAULT_COLOUR_PALETTE_ID\b[^=]*=\s*'([a-z0-9-]+)'", palettes_ts.read_text()
    )

    assert match is not None
    assert match.group(1) == DEFAULT_COLOUR_VARIANT


def test_scenario_limit_matches_editor():
    """The editor's add-button limit and the enforced limit cannot drift apart."""
    utils_file = (
        Path(__file__).resolve().parents[3]
        / "frontend/src/unfolding-scenario-block/studio-ui/utils.ts"
    )
    if not utils_file.exists():
        pytest.skip("frontend sources are not available")

    match = re.search(r"export const MAX_SCENARIOS = (\d+);", utils_file.read_text())

    assert match is not None
    assert int(match.group(1)) == MAX_SCENARIOS
