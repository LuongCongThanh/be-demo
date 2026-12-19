mod cli;
mod git;
mod npm;
mod overlay;
mod version;

use std::ffi::OsString;

pub fn run<I, S>(args: I) -> Result<(), String>
where
    I: IntoIterator<Item = S>,
    S: Into<OsString>,
{
    let parsed = cli::parse(args)?;
    if let cli::Parsed::Help = parsed {
        print!("{}", cli::usage());
        return Ok(());
    }

    let config = match parsed {
        cli::Parsed::Config(config) => config,
        cli::Parsed::Help => unreachable!(),
    };
    let base_dir = config.skills_root.join("delivering-tickets");
    let remote_head = git::ls_remote_head(&config.remote_url)?;
    let local_head = git::rev_parse(&base_dir)?;

    if remote_head == local_head {
        println!("UP TO DATE {local_head}");
        return Ok(());
    }

    println!("UPDATE AVAILABLE {local_head} -> {remote_head}");
    if config.check {
        return Ok(());
    }

    git::ensure_clean(&base_dir, &[])?;
    git::ensure_clean(
        &config.project_root,
        &[
            ".agents/skills/delivering-tickets-be-demo",
            ".claude/skills/delivering-tickets-be-demo",
            ".github/skills/delivering-tickets-be-demo",
        ],
    )?;

    let old_base_version = overlay::read_base_version(&base_dir)?;
    git::fetch_checkout(&base_dir, &config.remote_url)?;
    let new_base_version = overlay::read_base_version(&base_dir)?;
    let fetched_head = git::rev_parse(&base_dir)?;
    if fetched_head != remote_head {
        return Err(format!(
            "fetched HEAD {fetched_head} does not match remote HEAD {remote_head}"
        ));
    }

    if old_base_version != new_base_version {
        overlay::update(&config.project_root, &new_base_version)?;
        npm::run(&config.project_root, "agents:sync")?;
    }
    npm::run(&config.project_root, "agents:check")?;

    println!("UPDATED {local_head} -> {remote_head}");
    Ok(())
}
