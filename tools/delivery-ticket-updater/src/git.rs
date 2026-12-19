use std::path::Path;
use std::process::Command;

pub fn ls_remote_head(remote_url: &str) -> Result<String, String> {
    let output = run(Command::new("git").args(["ls-remote", remote_url, "refs/heads/main"]))?;
    parse_head(&output.stdout, "ls-remote")
}

pub fn rev_parse(directory: &Path) -> Result<String, String> {
    let output = run(Command::new("git")
        .args(["-C"])
        .arg(directory)
        .args(["rev-parse", "HEAD"]))?;
    parse_head(&output.stdout, "rev-parse")
}

pub fn ensure_clean(directory: &Path, paths: &[&str]) -> Result<(), String> {
    let mut command = Command::new("git");
    command
        .args(["-C"])
        .arg(directory)
        .args(["status", "--porcelain", "--untracked-files=all"]);
    if !paths.is_empty() {
        command.arg("--");
        command.args(paths);
    }
    let output = run(&mut command)?;
    let status = String::from_utf8_lossy(&output.stdout);
    if status.trim().is_empty() {
        Ok(())
    } else {
        Err(format!(
            "{} has dirty changes:\n{}",
            directory.display(),
            status.trim()
        ))
    }
}

pub fn fetch_checkout(directory: &Path, remote_url: &str) -> Result<(), String> {
    run(Command::new("git")
        .args(["-C"])
        .arg(directory)
        .args(["fetch", remote_url, "main"]))?;
    run(Command::new("git").args(["-C"]).arg(directory).args([
        "checkout",
        "--detach",
        "FETCH_HEAD",
    ]))?;
    Ok(())
}

fn parse_head(output: &[u8], source: &str) -> Result<String, String> {
    let text = String::from_utf8_lossy(output);
    let head = text
        .split_whitespace()
        .next()
        .ok_or_else(|| format!("{source} returned no HEAD"))?;
    if head.len() != 40 || !head.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err(format!("{source} returned an invalid HEAD: {head}"));
    }
    Ok(head.to_string())
}

fn run(command: &mut Command) -> Result<std::process::Output, String> {
    let output = command
        .output()
        .map_err(|error| format!("cannot run git: {error}"))?;
    if output.status.success() {
        Ok(output)
    } else {
        Err(format!(
            "git failed:\n{}",
            String::from_utf8_lossy(&output.stderr).trim()
        ))
    }
}
