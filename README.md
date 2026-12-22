# The WWW Magazine — Tutorial Source Code

Working source code for the developer tutorials on
[thewwwmagazine.com](https://thewwwmagazine.com).

Each folder is a complete, runnable project. Every folder's README links to the
full step-by-step article.

## Tutorials

| Project | Article | Stack |
|---|---|---|
| [ionic-supabase-auth](./ionic-supabase-auth) | [Ionic Supabase Auth: Email and Google Sign-In](https://thewwwmagazine.com/ionic-supabase-auth/) | Ionic 9, Angular 22, Capacitor 9, Supabase |
| [ionic-local-first](./ionic-local-first) | [Local-First Ionic App with Offline Sync](https://thewwwmagazine.com/ionic-local-first-offline-sync/) | Ionic 9, Angular 22, Capacitor 9, Dexie, Supabase |
| [embeddinggemma-code-search](./embeddinggemma-code-search) | [EmbeddingGemma 2 Tutorial: Local Code Search in Python](https://thewwwmagazine.com/embeddinggemma-2-code-search/) | Python, sentence-transformers, EmbeddingGemma 2 |

## How to run an example

```bash
git clone https://github.com/the-www-magazine/examples.git
cd examples/<project-folder>
npm install
npm start
```

Some projects need environment variables. Copy `.env.example` to `.env` in that
folder and fill in your own keys. Never commit real keys.

## Found a bug?

Open an issue and mention the project folder. Pull requests are welcome.

## Licence

MIT — use the code in your own projects, including commercial ones.
