use std::fs;
use std::path::Path;

use crate::version::Version;

pub fn read_base_version(base_dir: &Path) -> Result<Version, String> {
    read_version(&base_dir.join("SKILL.md"))
}

pub fn update(project_root: &Path, base_version: &Version) -> Result<(), String> {
    let overlay_dir = project_root
        .join(".agents")
        .join("skills")
        .join("delivering-tickets-be-demo");
    let skill_path = overlay_dir.join("SKILL.md");
    let changelog_path = overlay_dir.join("CHANGELOG.md");
    let skill = fs::read_to_string(&skill_path)
        .map_err(|error| format!("cannot read {}: {error}", skill_path.display()))?;
    let current_overlay_version = parse_frontmatter_version(&skill)?;
    let current_base_version = parse_required_base_version(&skill)?;
    if current_base_version == *base_version {
        return Ok(());
    }

    let new_overlay_version = current_overlay_version.bump_patch();
    let skill = replace_frontmatter_version(&skill, &new_overlay_version)?;
    let skill = replace_required_base_version(&skill, base_version)?;
    fs::write(&skill_path, skill)
        .map_err(|error| format!("cannot write {}: {error}", skill_path.display()))?;

    let changelog = fs::read_to_string(&changelog_path)
        .map_err(|error| format!("cannot read {}: {error}", changelog_path.display()))?;
    let changelog = prepend_changelog_entry(&changelog, &new_overlay_version, base_version)?;
    fs::write(&changelog_path, changelog)
        .map_err(|error| format!("cannot write {}: {error}", changelog_path.display()))?;
    Ok(())
}

/// Claude Code reads only `.claude/skills/`, so the overlay is copied there from `.agents/skills/`.
pub fn copy_to_claude(project_root: &Path) -> Result<(), String> {
    let source = project_root
        .join(".agents")
        .join("skills")
        .join("delivering-tickets-be-demo");
    let target = project_root
        .join(".claude")
        .join("skills")
        .join("delivering-tickets-be-demo");
    fs::create_dir_all(&target)
        .map_err(|error| format!("cannot create {}: {error}", target.display()))?;
    let entries = fs::read_dir(&source)
        .map_err(|error| format!("cannot read {}: {error}", source.display()))?;
    for entry in entries {
        let entry = entry.map_err(|error| format!("cannot read {}: {error}", source.display()))?;
        if entry.path().is_file() {
            fs::copy(entry.path(), target.join(entry.file_name())).map_err(|error| {
                format!("cannot copy {} to {}: {error}", entry.path().display(), target.display())
            })?;
        }
    }
    Ok(())
}

fn read_version(path: &Path) -> Result<Version, String> {
    let text = fs::read_to_string(path)
        .map_err(|error| format!("cannot read {}: {error}", path.display()))?;
    parse_frontmatter_version(&text)
}

fn parse_frontmatter_version(text: &str) -> Result<Version, String> {
    let version = text
        .lines()
        .find_map(|line| line.strip_prefix("version: "))
        .ok_or_else(|| "SKILL.md has no frontmatter version".to_string())?;
    Version::parse(version)
}

fn parse_required_base_version(text: &str) -> Result<Version, String> {
    let line = text
        .lines()
        .find(|line| line.contains("Its frontmatter `version` must be "))
        .ok_or_else(|| "overlay has no base version requirement".to_string())?;
    let start = line
        .find("must be ")
        .map(|index| index + "must be ".len())
        .ok_or_else(|| "invalid base version requirement".to_string())?;
    let end = line[start..]
        .find(" or newer.")
        .map(|index| start + index)
        .ok_or_else(|| "invalid base version requirement".to_string())?;
    Version::parse(&line[start..end])
}

fn replace_frontmatter_version(text: &str, version: &Version) -> Result<String, String> {
    replace_first_line(
        text,
        |line| line.starts_with("version: "),
        |_| format!("version: {version}"),
        "SKILL.md has no frontmatter version",
    )
}

fn replace_required_base_version(text: &str, version: &Version) -> Result<String, String> {
    replace_first_line(
        text,
        |line| line.contains("Its frontmatter `version` must be "),
        |line| {
            let start = line.find("must be ").map(|index| index + "must be ".len());
            let end = start.and_then(|start| {
                line[start..]
                    .find(" or newer.")
                    .map(|offset| start + offset)
            });
            match (start, end) {
                (Some(start), Some(end)) => {
                    format!("{}{}{}", &line[..start], version, &line[end..])
                }
                _ => line.to_string(),
            }
        },
        "overlay has no base version requirement",
    )
}

fn replace_first_line(
    text: &str,
    matches: impl Fn(&str) -> bool,
    replace: impl Fn(&str) -> String,
    missing_error: &str,
) -> Result<String, String> {
    let mut replaced = false;
    let mut lines = Vec::new();
    for line in text.lines() {
        if !replaced && matches(line) {
            lines.push(replace(line));
            replaced = true;
        } else {
            lines.push(line.to_string());
        }
    }
    if !replaced {
        return Err(missing_error.to_string());
    }
    Ok(lines.join("\n") + "\n")
}

fn prepend_changelog_entry(
    changelog: &str,
    overlay_version: &Version,
    base_version: &Version,
) -> Result<String, String> {
    let marker = format!("## {overlay_version}");
    if changelog.contains(&marker) {
        return Ok(changelog.to_string());
    }
    let first_entry = changelog
        .find("## ")
        .ok_or_else(|| "CHANGELOG.md has no version entry".to_string())?;
    let entry = format!(
        "## {overlay_version}\n\n\
         ### Changed: runs on delivering-tickets {base_version}\n\n\
         - Needs the base skill {base_version} or newer. Updated to the latest base commit.\n\n"
    );
    Ok(format!(
        "{}{}{}",
        &changelog[..first_entry],
        entry,
        &changelog[first_entry..]
    ))
}
