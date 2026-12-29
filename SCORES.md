# Putting the high scores online, for free

Without this, scores are kept on each player's own computer. Firebase's free Spark plan needs no payment details.

1. At https://console.firebase.google.com create a project. Say no to Google Analytics.
2. In the left panel open **Databases & Storage**, then **Firestore**, and choose **Create database**. Pick a location near you and **production mode**. If it asks, use Standard edition and leave the ID as `(default)`.
3. Open the **Rules** tab, replace everything with the contents of `online/firestore.rules`, and click **Publish**.
4. In **Project settings**, under **Your apps**, add a **Web app** (the `</>` icon, no Hosting). It shows a `projectId` and an `apiKey`.
5. Paste those two into `docs/scores.json`, then commit and push. There is nothing to build.

A Firebase web key is meant to be public. The rules protect the table: anyone can read it and add a believable score, and nobody can change or delete one. Someone determined could still post a fake score, which you can delete in the Firebase console.

Never link a billing account and the project can't cost anything. If the free daily limit is ever passed, the game falls back to scores on the player's own computer.
