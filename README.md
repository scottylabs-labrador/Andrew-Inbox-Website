# Taskboard

A personal task manager for classes. It keeps your tasks, due dates, and courses in one place, and can pull assignments in from Canvas and Gradescope.

## How it works

- The app is in the `taskboard` folder. It is a React + TypeScript site built with Vite.
- Data is stored in Supabase (a hosted database). Each account only sees its own rows.
- The "Sync now" button calls a Supabase edge function, which pulls assignments from Canvas and Gradescope and adds them as tasks.
- You can edit imported tasks. Later syncs will not overwrite fields you changed.

## Run it on your laptop

You need Node.js 18 or newer.

```
cd taskboard
npm install
npm run dev
```

Then open http://localhost:5173.

The `.env` file in `taskboard` already points at the Supabase project, so there is nothing to configure.

## First time using it

1. Sign up with an email and password.
2. If Supabase sends a confirmation email, click the link, then sign in.
3. To sync from Canvas, open Settings and paste a Canvas access token (Canvas > Account > Settings > New Access Token).

## Other commands

```
npm test         # run the tests
npm run build    # make a production build in dist/
```

More detail on the backend and design choices is in `taskboard/README.md`.
