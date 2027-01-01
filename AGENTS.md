# EasySubs for Jellyfin

## Branches

- Until the user changes this default, apply every requested change to both `main` and `custom/main`, including features, appearance and settings. An explicit branch restriction overrides the default for that request.
- Check the current branch and working tree before editing. Validate each affected branch and preserve branch-specific differences. Keep Custom-only changes out of `main`, the standard catalog and standard release tags. Never merge Custom back into `main` unless the user explicitly requests it.
- Preserve the original EasySubs experience on `main` except where the user requests changes.
- Write repository content, commit messages and release notes in English. Preserve multilingual learning data, localized resources and translation examples. Respond to the user in their language.

## Before implementing a feature that affects `custom/main`

1. Check the original [Nitrino/EasySubs](https://github.com/Nitrino/easysubs), the standard Jellyfin port and the current Custom branch. Use the upstream revision documented in [the research notes](docs/research.md) as the port baseline. Distinguish features added in newer upstream versions. Check the actual settings, shortcuts, source and relevant player behavior, including differences between the primary and secondary subtitle lines.
2. If an existing feature covers or could cover the request, explain where it exists and how to use it. Give the exact menu path, control names, values or shortcuts and a short way to verify the result. Mention any limitations or differences on Jellyfin Web and Desktop. If the feature exists only upstream, explain how to try it there and what the port lacks.
3. **Wait for the user to test the existing feature and report whether it meets their needs before changing that behavior.** If it works for them, leave it alone. If they confirm a gap, implement only the missing behavior on each requested branch. For a request with several features, apply this check to each one independently.
4. If no existing feature addresses the request, briefly report that finding and proceed with the implementation on each requested branch. Preserve native playback and Direct Play. Test the affected behavior.

## Commit and push responsibility

The agent owns commits and pushes for every task on either branch. Choose the number and organization of commits, and commit and push at useful points without asking for routine approval.

- Review the diff, run relevant checks and stage only the task's changes. Preserve unrelated work and keep credentials, private lab files and build output out of Git.
- Before finishing a task that changes the repository, commit and push all changes for that task to the corresponding branch on `origin`. Verify that the remote tip matches the intended commit and that no task changes remain uncommitted or unpushed.
- Resolve routine Git and validation issues independently. If a specific blocker genuinely requires the user, explain what remains, what has already been committed or pushed and exactly what input is needed. Never overwrite unrelated work to complete a push.
- A review or feature check that results in no changes needs no empty commit. Routine push authority does not include rewriting published history.
