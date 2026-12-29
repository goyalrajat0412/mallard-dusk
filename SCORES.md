# Putting the high scores online

Without this, scores are kept on each player's own computer. Google's Firebase has a free plan that is plenty for a hobby game.

1. Go to https://console.firebase.google.com and create a project. You can say no to Analytics.
2. In the project, open **Firestore Database** and create a database in **production mode**. Leave its name as `(default)`.
3. Open the **Rules** tab, replace everything with the contents of `online/firestore.rules`, and publish.
4. In **Project settings**, under **Your apps**, add a **Web app**. It shows a `projectId` and an `apiKey`.
5. Put them in `src/scores.js`: `export const ONLINE = { project: "your-project-id", key: "your-api-key" };`
6. Run `npm install && npm run build`, then commit and push.

The web API key is meant to be public. The rules are what protect the table: anyone can read it and add a believable score, and nobody can change or delete one. Someone determined could still post a fake score, and you can delete those in the Firebase console.
