from app.db.session import SessionLocal, init_db
from app.seed import seed_demo_data


def main() -> None:
    init_db()
    with SessionLocal() as session:
        seed_demo_data(session, force=True)
    print("Seeded Noirise demo data")


if __name__ == "__main__":
    main()
