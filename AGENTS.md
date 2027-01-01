# EasySubs for Jellyfin

## Branches

- Keep `main` faithful to the original EasySubs experience on Jellyfin.
- Use the long-lived `custom/main` branch for Custom features, appearance changes and additional settings. Check the current branch and working tree before editing. If a Custom request starts on `main`, switch safely to `custom/main` or use a separate worktree.
- Keep Custom changes out of `main`, the standard catalog and standard release tags. Never merge Custom back into `main` unless the user explicitly requests it.
- Write repository content, commit messages and release notes in English. Preserve multilingual learning data, localized resources and translation examples. Respond to the user in their language.

## Before implementing any Custom feature

1. Check the original [Nitrino/EasySubs](https://github.com/Nitrino/easysubs), the standard Jellyfin port and the current Custom branch. Use the upstream revision documented in [the research notes](docs/research.md) as the port baseline. Distinguish features added in newer upstream versions. Check the actual settings, shortcuts, source and relevant player behavior, including differences between the primary and secondary subtitle lines.
2. If an existing feature covers or could cover the request, explain where it exists and how to use it. Give the exact menu path, control names, values or shortcuts and a short way to verify the result. Mention any limitations or differences on Jellyfin Web and Desktop. If the feature exists only upstream, explain how to try it there and what the port lacks.
3. **Wait for the user to test the existing feature and report whether it meets their needs before changing that behavior.** If it works for them, leave it alone. If they confirm a gap, implement only the missing behavior on `custom/main`. For a request with several features, apply this check to each one independently.
4. If no existing feature addresses the request, briefly report that finding and proceed with the requested Custom implementation. Preserve native playback and Direct Play. Test the affected behavior.

## Commit, push and release responsibility

The agent owns commits, pushes and releases on both branches. Choose the number and organization of commits and publish ready changes autonomously without asking for routine approval.

- Review the diff, run relevant checks and stage only the task's changes. Preserve unrelated work and keep credentials, private lab files and build output out of Git.
- Before finishing a task that changes the repository, commit and push all changes for that task to the corresponding branch on `origin`. Verify that the remote tip matches the intended commit and that no task changes remain uncommitted or unpushed.
- When a task delivers a user-facing plugin change, publish a new version before finishing unless the user requests otherwise. Documentation, tests and internal work alone do not require a release.
- Build and test from the intended branch. Update version numbers, release notes and installation links. Publish the tagged GitHub release with the installable ZIP, verify the public download and checksum, then publish the corresponding Jellyfin catalog entry. Preserve earlier versions. Verify the update in the disposable lab and report the version and release link.
- Publish standard releases from `main` only. Keep the standard catalog reference in sync on `custom/main`. Publish Custom-only builds through a separate Custom channel when available. Never distribute them through the standard catalog. Publication does not authorize installing or restarting anything in production.
- Resolve routine Git, release and validation issues independently. If a specific blocker genuinely requires the user, explain what remains, what has already been committed or pushed and exactly what input is needed. Never overwrite unrelated work to complete a push.
- A review or feature check that results in no changes needs no empty commit. Routine push authority does not include rewriting published history.
