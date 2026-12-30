#![doc = include_str!("../README.md")]

#[cfg(feature = "documents")]
pub mod documents;
mod names;
mod page;
#[cfg(feature = "cli")]
pub mod project;
#[cfg(feature = "templates")]
pub mod templates;
mod validate;

pub use page::{
    apply_changes, changed_page, validate_page, ExpressionCheck, PageChangeError, PageOptions,
    PagePart,
};
pub use validate::{spec_field_refs, validate_view, SUPPORTED_VERSION};

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct ViewError {
    pub code: &'static str,
    pub message: String,
    pub path: String,
}

impl std::fmt::Display for ViewError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{} at {}: {}", self.code, self.path, self.message)
    }
}

impl std::error::Error for ViewError {}

impl ViewError {
    pub(crate) fn new(
        code: &'static str,
        path: impl Into<String>,
        message: impl Into<String>,
    ) -> Self {
        Self {
            code,
            message: message.into(),
            path: path.into(),
        }
    }
}
