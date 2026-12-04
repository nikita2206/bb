Delegation presets are user-defined; Tasks ships with none. Before dispatching
work, use `bb tasks preset list` and create a preset if the required one does
not already exist. Dispatch requires an existing preset.

Create or update the same execution selection exposed in the Tasks UI with
`--provider`, `--model`, `--reasoning`, and optional
`--service-tier <tier>`. A tier is an id the provider lists for the model
(`default`, `fast`, or another such as Codex `ultrafast`; see
`bb provider models <provider> --json`):

```sh
bb tasks preset create --name "Codex high" --provider codex \
  --model gpt-5.6-sol --reasoning high --service-tier fast \
  --permission auto
```

`preset update` accepts the same flags; `--clear-service-tier` clears a tier.
Do not combine it with `--service-tier`; `none` is a literal tier id.

`--environment` picks where dispatched threads run: `project-default` (the
default), `worktree` (a new worktree; `--base-branch`, `--machine`), or
`provider` with `--environment-provider <id>`, an id from
`bb environment providers --project <id>`. A provider that starts its own
machine (such as a VM) takes no `--machine`; other providers run on
`--machine` or the default machine. Providers that need inputs cannot be used
from a preset. Switching `--environment` on update clears the branch, machine
and provider you don't pass again.
