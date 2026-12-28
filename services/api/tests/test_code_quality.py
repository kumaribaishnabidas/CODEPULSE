from app.code_quality import analyze_source, calculate_maintenance_score


def test_python_analysis_reports_lines_todos_and_complexity():
    source = """def calculate(value):
    # TODO: validate input
    if value:
        return value and 2
    return 0
"""
    result = analyze_source("src/calculate.py", source)

    assert result["lines"] == 5
    assert result["todo_markers"] == 1
    assert result["functions"] == 1
    assert result["average_function_complexity"] == 3
    assert result["max_function_complexity"] == 3
    assert result["parse_error"] is None


def test_python_syntax_error_is_reported_not_hidden():
    result = analyze_source("broken.py", "def unfinished(:\n    pass\n")
    assert result["parse_error"].startswith("Python syntax error at line")


def test_javascript_metrics_are_explicitly_limited():
    result = analyze_source("src/app.ts", "const run = () => {\n  return true;\n};\n")
    assert result["functions"] == 1
    assert result["average_function_complexity"] is None
    assert result["max_function_complexity"] is None



def test_maintenance_score_is_transparent_and_penalizes_measured_signals():
    summary = {
        "long_files": 1,
        "long_functions": 2,
        "functions": 10,
        "todo_markers": 5,
        "total_lines": 1000,
        "python_files": 4,
        "python_parse_errors": 1,
        "python_functions": 10,
        "average_python_function_complexity": 4.0,
    }

    result = calculate_maintenance_score(
        summary,
        files_analyzed=10,
        file_reports=[
            {"path": "src/large.py", "language": "py", "long_file": True, "long_functions": 1, "todo_markers": 2, "parse_error": None, "max_function_complexity": 12},
            {"path": "src/broken.py", "language": "py", "long_file": False, "long_functions": 0, "todo_markers": 0, "parse_error": "Python syntax error at line 1", "max_function_complexity": None},
            {"path": "src/normal.ts", "language": "ts", "long_file": False, "long_functions": 0, "todo_markers": 0, "parse_error": None, "max_function_complexity": None},
        ],
    )

    assert 0 <= result["score"] <= 100
    assert result["band"] == "High attention"
    assert {factor["key"] for factor in result["factors"]} == {
        "long_files", "long_functions", "todo_density",
        "python_parse_errors", "python_complexity",
    }
    assert all(factor["weight"] > 0 for factor in result["factors"])
    assert all(0 <= factor["penalty"] <= factor["weight"] for factor in result["factors"])
    assert "weighted average" in result["method"]
    assert result["recommendations"]
    assert result["recommendations"][0]["priority"] in {"High", "Review"}
    assert all(item["action"] and item["caveat"] for item in result["recommendations"])
    parse_recommendation = next(item for item in result["recommendations"] if item["key"] == "python_parse_errors")
    assert parse_recommendation["affected_files"] == ["src/broken.py"]
    file_recommendation = next(item for item in result["recommendations"] if item["key"] == "long_files")
    assert file_recommendation["affected_files"] == ["src/large.py"]


def test_maintenance_score_excludes_python_only_factors_for_non_python_repositories():
    summary = {
        "long_files": 0,
        "long_functions": 0,
        "functions": 4,
        "todo_markers": 0,
        "total_lines": 120,
        "python_files": 0,
        "python_parse_errors": 0,
        "python_functions": 0,
        "average_python_function_complexity": None,
    }

    result = calculate_maintenance_score(summary, files_analyzed=3)

    assert result["score"] == 100
    assert result["band"] == "Strong"
    assert result["recommendations"] == []
    assert {factor["key"] for factor in result["factors"]} == {
        "long_files", "long_functions", "todo_density",
    }


def test_maintenance_score_returns_insufficient_data_without_analyzed_files():
    result = calculate_maintenance_score({}, files_analyzed=0)

    assert result["score"] is None
    assert result["band"] == "Insufficient data"
    assert result["factors"] == []

def test_javascript_typescript_metrics_ignore_comments_and_strings_and_measure_bodies():
    source = '''// function fake() { return "=>"; }
const text = "function notReal() {}";
function calculate(value) {
  if (value) {
    return value;
  }
  return null;
}
const normalize = (value) => {
  return String(value).trim();
};
const identity = value => value;
'''
    result = analyze_source("src/metrics.ts", source)

    assert result["functions"] == 3
    assert result["long_functions"] == 0
    assert result["max_function_lines"] == 6
    assert result["average_function_lines"] == 3.33
    assert result["average_function_complexity"] is None
    assert result["max_function_complexity"] is None


def test_javascript_metrics_count_multiline_arrow_and_ignore_comment_arrows():
    source = '''const disabled = () => 0;
/*
const fake = () => {
  return 1;
};
*/
const active = async (
  input: string,
) => {
  return input.toUpperCase();
};
'''
    result = analyze_source("src/worker.ts", source)

    assert result["functions"] == 2
    assert result["max_function_lines"] == 3
    assert result["average_function_lines"] == 2




def test_language_profiles_aggregate_repository_source_metrics():
    from app.code_quality import _language_profiles

    profiles = _language_profiles([
        {"language": "py", "lines": 120, "functions": 8, "long_functions": 1, "long_file": False, "todo_markers": 2},
        {"language": "ts", "lines": 240, "functions": 5, "long_functions": 0, "long_file": True, "todo_markers": 1},
        {"language": "py", "lines": 80, "functions": 3, "long_functions": 2, "long_file": True, "todo_markers": 4},
    ])

    assert profiles == [
        {"language": "ts", "files": 1, "total_lines": 240, "functions": 5, "long_functions": 0, "long_files": 1, "todo_markers": 1},
        {"language": "py", "files": 2, "total_lines": 200, "functions": 11, "long_functions": 3, "long_files": 1, "todo_markers": 6},
    ]


def test_language_profiles_returns_empty_list_without_files():
    from app.code_quality import _language_profiles

    assert _language_profiles([]) == []
