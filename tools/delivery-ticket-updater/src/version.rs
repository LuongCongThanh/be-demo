use std::fmt;

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Version {
    major: u64,
    minor: u64,
    patch: u64,
}

impl Version {
    pub fn parse(value: &str) -> Result<Self, String> {
        let parts: Vec<&str> = value.split('.').collect();
        if parts.len() != 3 {
            return Err(format!("invalid version: {value}"));
        }
        let major = parts[0]
            .parse::<u64>()
            .map_err(|_| format!("invalid version: {value}"))?;
        let minor = parts[1]
            .parse::<u64>()
            .map_err(|_| format!("invalid version: {value}"))?;
        let patch = parts[2]
            .parse::<u64>()
            .map_err(|_| format!("invalid version: {value}"))?;
        Ok(Self {
            major,
            minor,
            patch,
        })
    }

    pub fn bump_patch(&self) -> Self {
        Self {
            major: self.major,
            minor: self.minor,
            patch: self.patch + 1,
        }
    }
}

impl fmt::Display for Version {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(formatter, "{}.{}.{}", self.major, self.minor, self.patch)
    }
}
