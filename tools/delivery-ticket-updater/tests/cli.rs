use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};
use std::sync::atomic::{AtomicU64, Ordering};

static NEXT_TEMP: AtomicU64 = AtomicU64::new(0);

struct TempDir {
    path: PathBuf,
}

struct Fixture {
    _temp: TempDir,
    remote: PathBuf,
    seed: PathBuf,
    project: PathBuf,
    skills: PathBuf,
}

impl TempDir {
    fn new(label: &str) -> Self {
        let id = NEXT_TEMP.fetch_add(1, Ordering::Relaxed);
        let path = std::env::temp_dir().join(format!(
            "delivery-ticket-updater-{label}-{}-{id}",
            std::process::id()
        ));
        fs::create_dir_all(&path).expect("create temp directory");
        Self { path }
    }

    fn path(&self) -> &Path {
        &self.path
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.path);
    }
}

fn git(cwd: &Path, args: &[&str]) -> Output {
    let output = Command::new("git")
        .args(args)
        .current_dir(cwd)
        .output()
        .expect("run git");
    assert!(
        output.status.success(),
        "git {:?} failed:\n{}",
        args,
        String::from_utf8_lossy(&output.stderr)
    );
    output
}

fn git_init(cwd: &Path) {
    fs::create_dir_all(cwd).expect("create git directory");
    git(cwd, &["init", "-b", "main"]);
    git(cwd, &["config", "user.email", "test@example.com"]);
    git(cwd, &["config", "user.name", "Test User"]);
}

fn commit_all(cwd: &Path, message: &str) {
    git(cwd, &["add", "."]);
    git(cwd, &["commit", "-m", message]);
}

fn write(path: &Path, content: &str) {
    fs::create_dir_all(path.parent().expect("parent")).expect("create parent");
    fs::write(path, content).expect("write file");
}

fn base_skill(version: &str) -> String {
    format!(
        "---\nname: delivering-tickets\ndescription: Test base\nversion: {version}\n---\n\n# Base\n"
    )
}

fn overlay_skill(version: &str, base_version: &str) -> String {
    format!(
        "---\nname: delivering-tickets-be-demo\ndescription: Test overlay\nversion: {version}\n---\n\n# Overlay\n\nIts frontmatter `version` must be {base_version} or newer.\n"
    )
}

fn overlay_changelog(version: &str) -> String {
    format!("# Changelog\n\nAll changes.\n\n## {version}\n\n### Changed\n\n- Test entry.\n")
}

fn create_remote(temp: &TempDir, base_version: &str) -> (PathBuf, PathBuf) {
    let remote = temp.path().join("remote.git");
    let seed = temp.path().join("seed");
    git_init(&seed);
    write(&seed.join("SKILL.md"), &base_skill(base_version));
    commit_all(&seed, "initial base");
    git(
        &seed,
        &[
            "clone",
            "--bare",
            ".",
            remote.to_str().expect("remote path"),
        ],
    );
    git(
        &seed,
        &[
            "remote",
            "add",
            "origin",
            remote.to_str().expect("remote path"),
        ],
    );
    (remote, seed)
}

fn create_project(temp: &TempDir, overlay_version: &str, base_version: &str) -> PathBuf {
    let project = temp.path().join("project");
    git_init(&project);
    let overlay = project.join(".agents/skills/delivering-tickets-be-demo");
    write(
        &overlay.join("SKILL.md"),
        &overlay_skill(overlay_version, base_version),
    );
    write(
        &overlay.join("CHANGELOG.md"),
        &overlay_changelog(overlay_version),
    );
    commit_all(&project, "initial project");
    project
}

fn create_base_clone(temp: &TempDir, remote: &Path) -> PathBuf {
    let skills = temp.path().join("skills");
    fs::create_dir_all(&skills).expect("create skills");
    let output = Command::new("git")
        .args([
            "clone",
            remote.to_str().expect("remote path"),
            skills
                .join("delivering-tickets")
                .to_str()
                .expect("base path"),
        ])
        .output()
        .expect("clone base");
    assert!(
        output.status.success(),
        "clone failed:\n{}",
        String::from_utf8_lossy(&output.stderr)
    );
    skills
}

fn fixture(label: &str, base_version: &str, overlay_version: &str) -> Fixture {
    let temp = TempDir::new(label);
    let (remote, seed) = create_remote(&temp, base_version);
    let project = create_project(&temp, overlay_version, base_version);
    let skills = create_base_clone(&temp, &remote);
    Fixture {
        _temp: temp,
        remote,
        seed,
        project,
        skills,
    }
}

fn run_tool(project: &Path, skills: &Path, remote: &Path, extra_args: &[&str]) -> Output {
    let mut command = Command::new(
        std::env::var("CARGO_BIN_EXE_delivery-ticket-updater").expect("Cargo binary path"),
    );
    command
        .arg("--project-root")
        .arg(project)
        .arg("--skills-root")
        .arg(skills)
        .arg("--remote-url")
        .arg(remote)
        .args(extra_args);
    command.output().expect("run updater")
}

#[test]
fn check_reports_a_new_commit_without_writing() {
    let fixture = fixture("check", "0.5.0", "0.2.3");

    write(&fixture.seed.join("SKILL.md"), &base_skill("0.6.0"));
    commit_all(&fixture.seed, "new base");
    git(&fixture.seed, &["push", "origin", "main"]);

    let output = run_tool(
        &fixture.project,
        &fixture.skills,
        &fixture.remote,
        &["--check"],
    );
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert!(String::from_utf8_lossy(&output.stdout).contains("UPDATE AVAILABLE"));

    let base = fixture.skills.join("delivering-tickets");
    assert_eq!(
        fs::read_to_string(base.join("SKILL.md")).expect("read base"),
        base_skill("0.5.0")
    );
}

#[test]
fn check_uses_main_when_remote_default_branch_differs() {
    let fixture = fixture("main-ref", "0.5.0", "0.2.3");

    git(&fixture.seed, &["switch", "-c", "other"]);
    write(&fixture.seed.join("SKILL.md"), &base_skill("0.6.0"));
    commit_all(&fixture.seed, "other branch");
    git(&fixture.seed, &["push", "origin", "other"]);
    git(
        &fixture.remote,
        &["--git-dir", ".", "symbolic-ref", "HEAD", "refs/heads/other"],
    );

    let output = run_tool(
        &fixture.project,
        &fixture.skills,
        &fixture.remote,
        &["--check"],
    );
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert!(String::from_utf8_lossy(&output.stdout).contains("UP TO DATE"));
}

#[test]
fn apply_updates_base_and_overlay_when_base_version_changes() {
    let fixture = fixture("apply", "0.5.0", "0.2.3");

    write(&fixture.seed.join("SKILL.md"), &base_skill("0.6.0"));
    commit_all(&fixture.seed, "new base");
    git(&fixture.seed, &["push", "origin", "main"]);

    let output = run_tool(&fixture.project, &fixture.skills, &fixture.remote, &[]);
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );

    let base = fs::read_to_string(fixture.skills.join("delivering-tickets/SKILL.md"))
        .expect("read updated base");
    assert!(base.contains("version: 0.6.0"));

    let overlay = fs::read_to_string(
        fixture
            .project
            .join(".agents/skills/delivering-tickets-be-demo/SKILL.md"),
    )
    .expect("read overlay");
    assert!(overlay.contains("version: 0.2.4"));
    assert!(overlay.contains("must be 0.6.0 or newer"));

    let changelog = fs::read_to_string(
        fixture
            .project
            .join(".agents/skills/delivering-tickets-be-demo/CHANGELOG.md"),
    )
    .expect("read changelog");
    assert!(changelog.contains("## 0.2.4"));
    assert!(changelog.contains("delivering-tickets 0.6.0"));

    let claude = fixture.project.join(".claude/skills/delivering-tickets-be-demo");
    for name in ["SKILL.md", "CHANGELOG.md"] {
        let copy = fs::read_to_string(claude.join(name)).expect("read Claude copy");
        let source = fs::read_to_string(
            fixture
                .project
                .join(".agents/skills/delivering-tickets-be-demo")
                .join(name),
        )
        .expect("read overlay source");
        assert_eq!(copy, source, "{name} copied to .claude/skills");
    }
}

#[test]
fn apply_refuses_a_dirty_base() {
    let fixture = fixture("dirty", "0.5.0", "0.2.3");

    write(&fixture.seed.join("SKILL.md"), &base_skill("0.6.0"));
    commit_all(&fixture.seed, "new base");
    git(&fixture.seed, &["push", "origin", "main"]);

    let base = fixture.skills.join("delivering-tickets");
    write(&base.join("dirty.txt"), "dirty");

    let output = run_tool(&fixture.project, &fixture.skills, &fixture.remote, &[]);
    assert!(!output.status.success());
    assert!(String::from_utf8_lossy(&output.stderr).contains("dirty"));

    assert_eq!(
        fs::read_to_string(
            fixture
                .project
                .join(".agents/skills/delivering-tickets-be-demo/SKILL.md"),
        )
        .expect("read overlay"),
        overlay_skill("0.2.3", "0.5.0")
    );
}

#[test]
fn commit_change_without_version_change_keeps_overlay() {
    let fixture = fixture("same-version", "0.5.0", "0.2.3");

    write(&fixture.seed.join("README.md"), "new post-release fix\n");
    commit_all(&fixture.seed, "post-release fix");
    git(&fixture.seed, &["push", "origin", "main"]);

    let output = run_tool(&fixture.project, &fixture.skills, &fixture.remote, &[]);
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );

    assert_eq!(
        fs::read_to_string(
            fixture
                .project
                .join(".agents/skills/delivering-tickets-be-demo/SKILL.md"),
        )
        .expect("read overlay"),
        overlay_skill("0.2.3", "0.5.0")
    );
}

#[test]
fn apply_refuses_an_invalid_base_version() {
    let fixture = fixture("invalid-version", "0.5.0", "0.2.3");

    write(&fixture.seed.join("SKILL.md"), &base_skill("not-a-version"));
    commit_all(&fixture.seed, "invalid version");
    git(&fixture.seed, &["push", "origin", "main"]);

    let output = run_tool(&fixture.project, &fixture.skills, &fixture.remote, &[]);
    assert!(!output.status.success());
    assert!(String::from_utf8_lossy(&output.stderr).contains("invalid version"));
}
