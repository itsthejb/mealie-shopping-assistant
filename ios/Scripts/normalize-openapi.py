import json
from pathlib import Path
from typing import Any


SCRIPT_DIRECTORY = Path(__file__).resolve().parent
SOURCE_PATH = SCRIPT_DIRECTORY.parent / "Specs" / "openapi.json"
OUTPUT_PATH = SCRIPT_DIRECTORY.parent / "Sources" / "OpenAPI" / "openapi.yaml"


def normalize(value: Any) -> Any:
    if isinstance(value, dict):
        for child in value.values():
            normalize(child)

        if value.get("format") == "date-time":
            value.pop("format")

        branches = value.get("anyOf")
        if isinstance(branches, list):
            non_null_branches = [
                branch
                for branch in branches
                if not (isinstance(branch, dict) and branch.get("type") == "null")
            ]
            if not non_null_branches:
                raise ValueError("Cannot remove all anyOf branches")

            if len(non_null_branches) == 1:
                value.pop("anyOf")
                value.update(non_null_branches[0])
            else:
                value["anyOf"] = non_null_branches
    elif isinstance(value, list):
        for child in value:
            normalize(child)
    return value


def main() -> None:
    document = json.loads(SOURCE_PATH.read_text(encoding="utf-8"))
    normalized_document = normalize(document)

    # Keep date-time values as strings so Mealie timestamp variants decode losslessly.
    # JSON is a YAML 1.2 subset, so no Python YAML dependency is needed.
    OUTPUT_PATH.write_text(
        json.dumps(normalized_document, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
