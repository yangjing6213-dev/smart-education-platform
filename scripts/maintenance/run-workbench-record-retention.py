"""Run this maintenance command on the existing database host. Preview is the default."""
import argparse
import pathlib
import re
import subprocess
import sys


DATABASE = "enhe_trial_a1485"
RUNTIME_USER = "enhe_trial_boot_a1485"
DOCKER = ["/usr/bin/docker", "--host", "unix:///var/run/docker.sock"]
IMAGE = "sha256:de3a4eab8fdfa507ea92aac488b916b08089e515db49b055fe71dfa271ba3a28"
VOLUME = "enhe_trial_pg16_a1485_b4a2e12b2da44b0397901ed2d6762901"


def main():
    parser = argparse.ArgumentParser(description="Preview or apply the workbench retention policy")
    parser.add_argument("--apply", action="store_true", help="commit expiry on the verified workbench database")
    args = parser.parse_args()
    container = pathlib.Path("/etc/enhe-trial-a1485/pg/container.id").read_text(encoding="ascii").strip()
    if not re.fullmatch(r"[a-f0-9]{64}", container):
        raise ValueError("Database identifier is invalid")
    template = ('{{.Id}} {{.Image}} {{.State.Running}} '
                '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}')
    inspected = subprocess.run([*DOCKER, "inspect", "--format", template, container],
                               capture_output=True, check=True, text=True, timeout=10)
    if inspected.stdout.split() != [container, IMAGE, "true", VOLUME]:
        raise ValueError("Database identity has changed")
    script = pathlib.Path(__file__).with_name("workbench-record-retention.sql").read_bytes()
    if not script.startswith(b"\\set ON_ERROR_STOP on"):
        raise ValueError("Maintenance SQL file is invalid")
    # The installed database's existing credential stays inside its container.
    command = ('exec 3<&0; export PGCONNECT_TIMEOUT=5; exec /usr/local/bin/psql -X -qAt -W '
               '-v ON_ERROR_STOP=1 -h 127.0.0.1 -p 54385 -U "$1" -d "$2" '
               '-v expected_database="$2" -v apply_retention="$3" -f /dev/fd/3 < /run/pg-bootstrap.password')
    run = subprocess.run([*DOCKER, "exec", "-i", "--user", "70:70", container, "sh", "-ec", command,
                          "retention", RUNTIME_USER, DATABASE, "true" if args.apply else "false"],
                         input=script, capture_output=True, timeout=480)
    if run.returncode:
        # Data values reported by PostgreSQL must never enter the service journal.
        reasons = ("Database name or retention operator does not match", "lock timeout", "statement timeout",
                   "could not obtain lock", "Another record retention job is active",
                   "Circular retention dependency", "Retention count changed", "permission denied")
        reason = next((v for v in reasons if v.encode() in run.stderr), "Database maintenance failed")
        raise RuntimeError(reason)
    rows = run.stdout.decode("ascii").strip().splitlines()
    if not all(re.fullmatch(r"(?:public\.)?[a-z_]+\|\d+", row) for row in rows):
        raise ValueError("Unexpected maintenance output")
    print("mode=" + ("apply" if args.apply else "preview"))
    for row in rows:
        print(row)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, RuntimeError, subprocess.SubprocessError) as exc:
        if isinstance(exc, (ValueError, RuntimeError)):
            print(str(exc), file=sys.stderr)
        else:
            print(type(exc).__name__, file=sys.stderr)
        sys.exit(1)
