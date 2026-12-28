from app.code_quality import analyze_source


def test_python_analysis_reports_lines_todos_and_complexity():
    source = """def calculate(value):
    # TODO: validate input
    if value:
        return value and 2
    return 0
"""
    result = analyze_source("src/calculate.py", source)

    assert result["lines"] == 6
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
