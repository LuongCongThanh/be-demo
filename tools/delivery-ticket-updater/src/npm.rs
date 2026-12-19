use std::path::Path;
use std::process::Command;

pub fn run(project_root: &Path, script: &str) -> Result<(), String> {
    let npm = if cfg!(windows) { "npm.cmd" } else { "npm" };
    let output = Command::new(npm)
        .args(["run", script])
        .current_dir(project_root)
        .output()
        .map_err(|error| format!("cannot run npm run {script}: {error}"))?;
    if output.status.success() {
        Ok(())
    } else {
        Err(format!(
            "npm run {script} failed:\n{}",
            String::from_utf8_lossy(&output.stderr).trim()
        ))
    }
}
