use serde_json::Value;

use crate::ViewError;

pub const SUPPORTED_VERSION: u64 = 1;

const COLUMN_FORMATS: [&str; 5] = ["text", "date", "datetime", "number", "boolean"];
const FILTER_OPERATORS: [&str; 10] = [
    "eq", "ne", "contains", "gt", "gte", "lt", "lte", "in", "is_null", "not_null",
];
const ORDER_DIRS: [&str; 2] = ["asc", "desc"];
const SUBMIT_ACTIONS: [&str; 4] = ["save", "save_and_new", "save_and_close", "cancel"];
const MAX_PAGE_SIZE: i64 = 500;
const MEASURES: [&str; 5] = ["count", "sum", "avg", "min", "max"];
const CHART_FORMS: [&str; 7] = ["bar", "line", "area", "pie", "donut", "radar", "table"];
const FIGURE_FORMATS: [&str; 3] = ["number", "duration", "money"];
const MAX_PERIOD_DAYS: i64 = 3660;

pub fn spec_field_refs(view_type: &str, spec: &Value) -> Vec<String> {
    let mut fields = Vec::new();
    let mut push = |value: Option<&Value>| {
        if let Some(field) = value.and_then(Value::as_str) {
            if !field.trim().is_empty() && !fields.iter().any(|f| f == field) {
                fields.push(field.to_string());
            }
        }
    };
    match view_type {
        "list" => {
            for column in spec["columns"].as_array().into_iter().flatten() {
                push(column.get("field"));
            }
            for filter in spec["filters"].as_array().into_iter().flatten() {
                push(filter.get("field"));
            }
            for term in spec["default_order"].as_array().into_iter().flatten() {
                push(term.get("field"));
            }
        }
        "form" => {
            for entry in spec["layout"].as_array().into_iter().flatten() {
                match (entry.get("group"), entry.get("field")) {
                    (Some(_), _) => {
                        for field in entry["fields"].as_array().into_iter().flatten() {
                            push(Some(field));
                        }
                    }
                    (None, Some(field)) => push(Some(field)),
                    (None, None) => {}
                }
            }
        }
        _ => {}
    }
    fields
}

pub fn validate_view(view_type: &str, spec: &Value) -> Result<(), Vec<ViewError>> {
    let mut errors = Vec::new();
    let Some(object) = spec.as_object() else {
        return Err(vec![ViewError::new(
            "vk.not_object",
            "$",
            "a view spec must be a JSON object",
        )]);
    };
    match object.get("v") {
        None => {}
        Some(v) if v.as_u64() == Some(SUPPORTED_VERSION) => {}
        Some(_) => errors.push(ViewError::new(
            "vk.unsupported_version",
            "$.v",
            format!("only spec version {SUPPORTED_VERSION} is supported"),
        )),
    }
    match view_type {
        "list" => validate_list(object, &mut errors),
        "form" => validate_form(object, &mut errors),
        "kanban" => validate_kanban(object, &mut errors),
        "dashboard" => validate_dashboard(object, &mut errors),
        "portal_page" => validate_portal_page(object, &mut errors),
        "block" => {}
        other => errors.push(ViewError::new(
            "vk.unknown_view_type",
            "$",
            format!("unknown view type: {other}"),
        )),
    }
    if errors.is_empty() {
        Ok(())
    } else {
        Err(errors)
    }
}

fn require_model(object: &serde_json::Map<String, Value>, errors: &mut Vec<ViewError>) {
    match object.get("model") {
        Some(Value::String(model)) if !model.trim().is_empty() => {}
        _ => errors.push(ViewError::new(
            "vk.missing_model",
            "$.model",
            "a non-empty `model` string is required",
        )),
    }
}

fn validate_label(path: String, value: &Value, errors: &mut Vec<ViewError>) {
    let valid = value
        .as_object()
        .is_some_and(|map| !map.is_empty() && map.values().all(|v| v.is_string()));
    if !valid {
        errors.push(ViewError::new(
            "vk.invalid_label",
            path,
            "a label is a non-empty map of locale to string",
        ));
    }
}

fn is_filled(value: Option<&Value>) -> bool {
    value.is_some_and(|v| v.as_str().is_some_and(|s| !s.trim().is_empty()))
}

fn validate_filters(filters: &Value, at: &str, errors: &mut Vec<ViewError>) {
    let Some(filters) = filters.as_array() else {
        errors.push(ViewError::new(
            "vk.filters_not_array",
            at,
            "`filters` is an array",
        ));
        return;
    };
    for (i, filter) in filters.iter().enumerate() {
        let path = format!("{at}[{i}]");
        let Some(filter) = filter.as_object() else {
            errors.push(ViewError::new(
                "vk.filter_not_object",
                path,
                "a filter is an object",
            ));
            continue;
        };
        if !is_filled(filter.get("field")) {
            errors.push(ViewError::new(
                "vk.filter_missing_field",
                path.clone(),
                "a filter requires a non-empty `field`",
            ));
        }
        match filter.get("operator") {
            Some(Value::String(op)) if FILTER_OPERATORS.contains(&op.as_str()) => {}
            Some(_) => errors.push(ViewError::new(
                "vk.filter_unknown_operator",
                format!("{path}.operator"),
                format!("operator must be one of {}", FILTER_OPERATORS.join(", ")),
            )),
            None => errors.push(ViewError::new(
                "vk.filter_missing_operator",
                format!("{path}.operator"),
                format!("operator must be one of {}", FILTER_OPERATORS.join(", ")),
            )),
        }
    }
}

fn validate_list(object: &serde_json::Map<String, Value>, errors: &mut Vec<ViewError>) {
    require_model(object, errors);

    let mut column_fields: Vec<&str> = Vec::new();
    match object.get("columns") {
        Some(Value::Array(columns)) if !columns.is_empty() => {
            for (i, column) in columns.iter().enumerate() {
                let path = format!("$.columns[{i}]");
                let Some(column) = column.as_object() else {
                    errors.push(ViewError::new(
                        "vk.column_not_object",
                        path,
                        "a column is an object",
                    ));
                    continue;
                };
                match column.get("field") {
                    Some(Value::String(field)) if !field.trim().is_empty() => {
                        column_fields.push(field)
                    }
                    _ => errors.push(ViewError::new(
                        "vk.column_missing_field",
                        path.clone(),
                        "a column requires a non-empty `field`",
                    )),
                }
                if let Some(label) = column.get("label") {
                    validate_label(format!("{path}.label"), label, errors);
                }
                if let Some(format) = column.get("format") {
                    let known = format.as_str().is_some_and(|f| COLUMN_FORMATS.contains(&f));
                    if !known {
                        errors.push(ViewError::new(
                            "vk.unknown_column_format",
                            format!("{path}.format"),
                            format!("format must be one of {}", COLUMN_FORMATS.join(", ")),
                        ));
                    }
                }
            }
        }
        _ => errors.push(ViewError::new(
            "vk.empty_columns",
            "$.columns",
            "a list requires at least one column",
        )),
    }

    if let Some(filters) = object.get("filters") {
        validate_filters(filters, "$.filters", errors);
    }

    if let Some(order) = object.get("default_order") {
        match order.as_array() {
            Some(order) => {
                for (i, term) in order.iter().enumerate() {
                    let path = format!("$.default_order[{i}]");
                    let Some(term) = term.as_object() else {
                        errors.push(ViewError::new(
                            "vk.order_not_object",
                            path,
                            "an order term is an object",
                        ));
                        continue;
                    };
                    match term.get("field") {
                        Some(Value::String(field)) if !field.trim().is_empty() => {
                            if !column_fields.contains(&field.as_str()) {
                                errors.push(ViewError::new(
                                    "vk.order_field_not_in_columns",
                                    format!("{path}.field"),
                                    "an order term must reference a listed column",
                                ));
                            }
                        }
                        _ => errors.push(ViewError::new(
                            "vk.order_missing_field",
                            path.clone(),
                            "an order term requires a non-empty `field`",
                        )),
                    }
                    match term.get("dir") {
                        Some(Value::String(dir)) if ORDER_DIRS.contains(&dir.as_str()) => {}
                        _ => errors.push(ViewError::new(
                            "vk.order_invalid_dir",
                            format!("{path}.dir"),
                            "dir must be asc or desc",
                        )),
                    }
                }
            }
            None => errors.push(ViewError::new(
                "vk.order_not_array",
                "$.default_order",
                "`default_order` is an array",
            )),
        }
    }

    if let Some(pagination) = object.get("pagination") {
        let size = pagination.get("size").and_then(Value::as_i64);
        match size {
            Some(size) if (1..=MAX_PAGE_SIZE).contains(&size) => {}
            _ => errors.push(ViewError::new(
                "vk.invalid_page_size",
                "$.pagination.size",
                format!("page size must be an integer between 1 and {MAX_PAGE_SIZE}"),
            )),
        }
    }
}

fn check_layout_field<'a>(
    path: String,
    field: &'a Value,
    seen_fields: &mut Vec<&'a str>,
    errors: &mut Vec<ViewError>,
) {
    match field.as_str() {
        Some(field) if !field.trim().is_empty() => {
            if seen_fields.contains(&field) {
                errors.push(ViewError::new(
                    "vk.duplicate_field",
                    path,
                    format!("field {field} appears twice in the layout"),
                ));
            } else {
                seen_fields.push(field);
            }
        }
        _ => errors.push(ViewError::new(
            "vk.layout_missing_field",
            path,
            "a layout entry requires a non-empty field name",
        )),
    }
}

fn validate_form(object: &serde_json::Map<String, Value>, errors: &mut Vec<ViewError>) {
    require_model(object, errors);

    let mut seen_fields: Vec<&str> = Vec::new();

    match object.get("layout") {
        Some(Value::Array(layout)) if !layout.is_empty() => {
            for (i, entry) in layout.iter().enumerate() {
                let path = format!("$.layout[{i}]");
                let Some(entry) = entry.as_object() else {
                    errors.push(ViewError::new(
                        "vk.layout_not_object",
                        path,
                        "a layout entry is an object",
                    ));
                    continue;
                };
                match (entry.get("group"), entry.get("field")) {
                    (Some(group), _) => {
                        validate_label(format!("{path}.group"), group, errors);
                        match entry.get("fields") {
                            Some(Value::Array(fields)) if !fields.is_empty() => {
                                for (j, field) in fields.iter().enumerate() {
                                    check_layout_field(
                                        format!("{path}.fields[{j}]"),
                                        field,
                                        &mut seen_fields,
                                        errors,
                                    );
                                }
                            }
                            _ => errors.push(ViewError::new(
                                "vk.group_missing_fields",
                                format!("{path}.fields"),
                                "a group requires a non-empty `fields` array",
                            )),
                        }
                    }
                    (None, Some(field)) => {
                        check_layout_field(
                            format!("{path}.field"),
                            field,
                            &mut seen_fields,
                            errors,
                        );
                        if let Some(widget) = entry.get("widget") {
                            if !widget.as_str().is_some_and(|w| !w.trim().is_empty()) {
                                errors.push(ViewError::new(
                                    "vk.invalid_widget",
                                    format!("{path}.widget"),
                                    "a widget is a non-empty string",
                                ));
                            }
                        }
                    }
                    (None, None) => errors.push(ViewError::new(
                        "vk.layout_missing_field",
                        path,
                        "a layout entry is either a group or a field",
                    )),
                }
            }
        }
        _ => errors.push(ViewError::new(
            "vk.missing_layout",
            "$.layout",
            "a form requires a non-empty `layout` array",
        )),
    }

    if let Some(validation) = object.get("validation") {
        let valid = validation
            .as_str()
            .is_some_and(|v| v.starts_with("formkrafter:") && v.len() > "formkrafter:".len());
        if !valid {
            errors.push(ViewError::new(
                "vk.invalid_validation_ref",
                "$.validation",
                "a validation reference starts with `formkrafter:`",
            ));
        }
    }

    if let Some(actions) = object.get("submit_actions") {
        match actions.as_array() {
            Some(actions) if !actions.is_empty() => {
                for (i, action) in actions.iter().enumerate() {
                    if !action.as_str().is_some_and(|a| SUBMIT_ACTIONS.contains(&a)) {
                        errors.push(ViewError::new(
                            "vk.unknown_submit_action",
                            format!("$.submit_actions[{i}]"),
                            format!("submit action must be one of {}", SUBMIT_ACTIONS.join(", ")),
                        ));
                    }
                }
            }
            _ => errors.push(ViewError::new(
                "vk.invalid_submit_actions",
                "$.submit_actions",
                "`submit_actions` is a non-empty array",
            )),
        }
    }
}

fn validate_kanban(object: &serde_json::Map<String, Value>, errors: &mut Vec<ViewError>) {
    require_model(object, errors);
    if !object
        .get("group_by")
        .is_some_and(|g| g.as_str().is_some_and(|s| !s.trim().is_empty()))
    {
        errors.push(ViewError::new(
            "vk.missing_group_by",
            "$.group_by",
            "a kanban requires a non-empty `group_by`",
        ));
    }
    match object.get("card").and_then(Value::as_object) {
        Some(card)
            if card
                .get("title")
                .is_some_and(|t| t.as_str().is_some_and(|s| !s.trim().is_empty())) => {}
        _ => errors.push(ViewError::new(
            "vk.missing_card_title",
            "$.card.title",
            "a kanban card requires a non-empty `title`",
        )),
    }
}

fn validate_dashboard(object: &serde_json::Map<String, Value>, errors: &mut Vec<ViewError>) {
    if let Some(cols) = object.get("grid").and_then(|g| g.get("cols")) {
        if !cols.as_i64().is_some_and(|c| (1..=24).contains(&c)) {
            errors.push(ViewError::new(
                "vk.invalid_grid_cols",
                "$.grid.cols",
                "grid cols must be an integer between 1 and 24",
            ));
        }
    }
    if let Some(filters) = object.get("filters") {
        validate_filters(filters, "$.filters", errors);
    }
    if let Some(period) = object.get("period") {
        validate_period(period, errors);
    }
    match object.get("cells") {
        Some(Value::Array(cells)) => {
            for (i, cell) in cells.iter().enumerate() {
                let path = format!("$.cells[{i}]");
                let Some(cell) = cell.as_object() else {
                    errors.push(ViewError::new(
                        "vk.cell_not_object",
                        path,
                        "a cell is an object",
                    ));
                    continue;
                };
                if !cell
                    .get("kind")
                    .is_some_and(|k| k.as_str().is_some_and(|s| !s.trim().is_empty()))
                {
                    errors.push(ViewError::new(
                        "vk.missing_kind",
                        format!("{path}.kind"),
                        "a cell requires a non-empty `kind`",
                    ));
                }
                for axis in ["x", "y", "w", "h"] {
                    if !cell
                        .get(axis)
                        .is_some_and(|v| v.as_i64().is_some_and(|n| n >= 0))
                    {
                        errors.push(ViewError::new(
                            "vk.cell_invalid_geometry",
                            format!("{path}.{axis}"),
                            "cell geometry is a non-negative integer",
                        ));
                    }
                }
                if let Some(measure) = cell.get("measure") {
                    validate_measure(measure, &format!("{path}.measure"), errors);
                }
                if let Some(chart) = cell.get("chart") {
                    if !chart.as_str().is_some_and(|c| CHART_FORMS.contains(&c)) {
                        errors.push(ViewError::new(
                            "vk.unknown_chart",
                            format!("{path}.chart"),
                            format!("chart must be one of {}", CHART_FORMS.join(", ")),
                        ));
                    }
                }
                if let Some(filters) = cell.get("filters") {
                    validate_filters(filters, &format!("{path}.filters"), errors);
                }
                if let Some(format) = cell.get("format") {
                    if !format.as_str().is_some_and(|f| FIGURE_FORMATS.contains(&f)) {
                        errors.push(ViewError::new(
                            "vk.unknown_format",
                            format!("{path}.format"),
                            format!("format must be one of {}", FIGURE_FORMATS.join(", ")),
                        ));
                    }
                }
                if let Some(currency) = cell.get("currency") {
                    let code = currency.as_str().unwrap_or_default();
                    if code.len() != 3 || !code.chars().all(|c| c.is_ascii_uppercase()) {
                        errors.push(ViewError::new(
                            "vk.invalid_currency",
                            format!("{path}.currency"),
                            "currency is an ISO 4217 code of three capital letters",
                        ));
                    }
                }
                if cell.get("kind").and_then(Value::as_str) == Some("text") {
                    let said = cell
                        .get("text")
                        .and_then(Value::as_object)
                        .is_some_and(|t| t.values().any(|v| is_filled(Some(v))));
                    if !said {
                        errors.push(ViewError::new(
                            "vk.missing_text",
                            format!("{path}.text"),
                            "a text cell requires a `text` label",
                        ));
                    }
                }
            }
        }
        _ => errors.push(ViewError::new(
            "vk.missing_cells",
            "$.cells",
            "a dashboard requires a `cells` array",
        )),
    }
}

fn validate_period(period: &Value, errors: &mut Vec<ViewError>) {
    let Some(period) = period.as_object() else {
        errors.push(ViewError::new(
            "vk.invalid_period",
            "$.period",
            "a period is an object",
        ));
        return;
    };
    if !is_filled(period.get("field")) {
        errors.push(ViewError::new(
            "vk.period_missing_field",
            "$.period.field",
            "a period requires a non-empty `field`",
        ));
    }
    if !period
        .get("days")
        .and_then(Value::as_i64)
        .is_some_and(|d| (1..=MAX_PERIOD_DAYS).contains(&d))
    {
        errors.push(ViewError::new(
            "vk.invalid_period_days",
            "$.period.days",
            format!("period days is an integer between 1 and {MAX_PERIOD_DAYS}"),
        ));
    }
    if period.get("compare").is_some_and(|c| !c.is_boolean()) {
        errors.push(ViewError::new(
            "vk.invalid_period_compare",
            "$.period.compare",
            "period compare is a boolean",
        ));
    }
}

fn validate_measure(measure: &Value, path: &str, errors: &mut Vec<ViewError>) {
    let Some(measure) = measure.as_object() else {
        errors.push(ViewError::new(
            "vk.invalid_measure",
            path,
            "a measure is an object",
        ));
        return;
    };
    match measure.get("agg").and_then(Value::as_str) {
        Some(agg) if MEASURES.contains(&agg) => {
            if agg != "count" && !is_filled(measure.get("field")) {
                errors.push(ViewError::new(
                    "vk.measure_missing_field",
                    format!("{path}.field"),
                    format!("a {agg} requires a non-empty `field`"),
                ));
            }
        }
        _ => errors.push(ViewError::new(
            "vk.unknown_measure",
            format!("{path}.agg"),
            format!("agg must be one of {}", MEASURES.join(", ")),
        )),
    }
}

/// A custom element name: lowercase, starting with a letter, with a hyphen.
fn is_element_tag(tag: &str) -> bool {
    tag.starts_with(|c: char| c.is_ascii_lowercase())
        && tag.contains('-')
        && tag
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, '-' | '.' | '_'))
}

fn validate_element_block(block: &Value, path: &str, errors: &mut Vec<ViewError>) {
    if !block
        .get("tag")
        .and_then(Value::as_str)
        .is_some_and(is_element_tag)
    {
        errors.push(ViewError::new(
            "vk.invalid_element_tag",
            format!("{path}.tag"),
            "an element block requires a custom element `tag` (lowercase, with a hyphen)",
        ));
    }
    if block
        .get("props")
        .is_some_and(|p| !p.is_object() && !p.is_null())
    {
        errors.push(ViewError::new(
            "vk.invalid_element_props",
            format!("{path}.props"),
            "the `props` of an element block is an object",
        ));
    }
}

fn validate_portal_page(object: &serde_json::Map<String, Value>, errors: &mut Vec<ViewError>) {
    match object.get("route").and_then(Value::as_str) {
        Some(route) if route.starts_with('/') => {}
        _ => errors.push(ViewError::new(
            "vk.invalid_route",
            "$.route",
            "a portal page requires a `route` starting with `/`",
        )),
    }
    match object.get("blocks") {
        Some(Value::Array(blocks)) if !blocks.is_empty() => {
            for (i, block) in blocks.iter().enumerate() {
                if !block
                    .get("kind")
                    .is_some_and(|k| k.as_str().is_some_and(|s| !s.trim().is_empty()))
                {
                    errors.push(ViewError::new(
                        "vk.missing_kind",
                        format!("$.blocks[{i}].kind"),
                        "a block requires a non-empty `kind`",
                    ));
                }
                if block.get("kind").and_then(Value::as_str) == Some("element") {
                    validate_element_block(block, &format!("$.blocks[{i}]"), errors);
                }
            }
        }
        _ => errors.push(ViewError::new(
            "vk.missing_blocks",
            "$.blocks",
            "a portal page requires a non-empty `blocks` array",
        )),
    }
}
