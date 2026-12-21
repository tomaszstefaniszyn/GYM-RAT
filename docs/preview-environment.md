# Preview environment

The staging branch is intended for testing application changes before merging to the production branch.

- Use a separate PostgreSQL database and dedicated preview-only authentication secrets.
- Populate the test database with synthetic data; never copy real client records or production credentials to preview.
- Do not configure production email credentials in the preview environment.
- Keep preview deployments protected and confirm test migrations and login before promoting changes.
