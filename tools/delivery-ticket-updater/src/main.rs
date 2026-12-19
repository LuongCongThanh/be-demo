use std::process::ExitCode;

fn main() -> ExitCode {
    match delivery_ticket_updater::run(std::env::args_os().skip(1)) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("ERROR: {error}");
            ExitCode::FAILURE
        }
    }
}
