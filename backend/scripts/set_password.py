"""Set a new password for an existing LandBid account.

Run from the backend folder:
    .venv\\Scripts\\python.exe -m scripts.set_password admin@example.com

The password is typed at a hidden prompt, never passed on the command line
(command lines are saved in shell history and visible to other programs).
"""
import sys
from getpass import getpass

from sqlalchemy import select

from app.database import SessionLocal
from app.models import User
from app.security.password import hash_password

MIN_LENGTH = 8
MAX_LENGTH = 128


def main() -> int:
    if len(sys.argv) != 2:
        print("Usage: python -m scripts.set_password <email>")
        return 2
    email = sys.argv[1].strip().lower()

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            print(f"No account found for {email}. Nothing changed.")
            return 1

        print(f"Setting a new password for {user.name} <{user.email}> (role: {user.role}).")
        password = getpass("New password (hidden): ")
        if not MIN_LENGTH <= len(password) <= MAX_LENGTH:
            print(f"Password must be {MIN_LENGTH}-{MAX_LENGTH} characters. Nothing changed.")
            return 1
        if getpass("Type it again (hidden): ") != password:
            print("The two passwords do not match. Nothing changed.")
            return 1

        # Store only the Argon2 hash, exactly like registration does.
        user.password_hash = hash_password(password)
        db.commit()

    print("Password updated. You can log in with it now.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
