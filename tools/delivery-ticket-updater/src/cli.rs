use std::ffi::OsString;
use std::path::PathBuf;

pub struct Config {
    pub check: bool,
    pub project_root: PathBuf,
    pub skills_root: PathBuf,
    pub remote_url: String,
}

pub enum Parsed {
    Config(Config),
    Help,
}

pub fn parse<I, S>(args: I) -> Result<Parsed, String>
where
    I: IntoIterator<Item = S>,
    S: Into<OsString>,
{
    let args: Vec<OsString> = args.into_iter().map(Into::into).collect();
    let mut check = false;
    let mut project_root = None;
    let mut skills_root = None;
    let mut remote_url = None;
    let mut index = 0;

    while index < args.len() {
        let arg = args[index].to_string_lossy();
        match arg.as_ref() {
            "--check" => check = true,
            "--apply" => check = false,
            "--help" | "-h" => return Ok(Parsed::Help),
            "--project-root" => {
                project_root = Some(next_path(&args, index, "--project-root")?);
                index += 1;
            }
            "--skills-root" => {
                skills_root = Some(next_path(&args, index, "--skills-root")?);
                index += 1;
            }
            "--remote-url" => {
                remote_url = Some(next_string(&args, index, "--remote-url")?);
                index += 1;
            }
            _ => return Err(format!("unknown argument: {arg}")),
        }
        index += 1;
    }

    Ok(Parsed::Config(Config {
        check,
        project_root: project_root.unwrap_or(
            std::env::current_dir()
                .map_err(|error| format!("cannot resolve current directory: {error}"))?,
        ),
        skills_root: skills_root.unwrap_or(home_skills_root()?),
        remote_url: remote_url
            .unwrap_or_else(|| "https://github.com/LuongCongThanh/delivery-ticket.git".to_string()),
    }))
}

fn next_path(args: &[OsString], index: usize, option: &str) -> Result<PathBuf, String> {
    let value = args
        .get(index + 1)
        .ok_or_else(|| format!("{option} requires a path"))?;
    Ok(PathBuf::from(value))
}

fn next_string(args: &[OsString], index: usize, option: &str) -> Result<String, String> {
    let value = args
        .get(index + 1)
        .ok_or_else(|| format!("{option} requires a value"))?;
    Ok(value.to_string_lossy().into_owned())
}

fn home_skills_root() -> Result<PathBuf, String> {
    let home = std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .ok_or_else(|| "cannot resolve home directory; set HOME or USERPROFILE".to_string())?;
    Ok(PathBuf::from(home).join(".agents").join("skills"))
}

pub fn usage() -> &'static str {
    "usage: delivery-ticket-updater [--check] [--apply]\n\
     \n\
     --check                 detect an update without writing\n\
     --apply                 apply an update (default)\n\
     --project-root <path>   be-demo project root\n\
     --skills-root <path>    directory containing delivering-tickets\n\
     --remote-url <url>      delivery-ticket Git remote\n\
"
}
