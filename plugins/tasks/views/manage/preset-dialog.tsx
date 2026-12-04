import { useState } from "react";
import {
  experimental_PermissionModePicker as PermissionModePicker,
  experimental_ProviderModelPicker as ProviderModelPicker,
  type ExperimentalProviderModelPickerValue,
} from "@get-bb/plugin-sdk/app";
import type { Preset, PresetPermissionMode } from "../../shared/contract.js";
import { PRESET_ENVIRONMENT_KINDS } from "../../shared/contract.js";
import { errorMessage } from "../../shared/errors.js";
import type { TasksRpc } from "../../shell/data.js";
import {
  selectEnvironmentProviders,
  selectMachines,
  useTasksQuery,
} from "../../shell/data.js";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "./shared.js";

type ReasoningLevel = ExperimentalProviderModelPickerValue["reasoningLevel"];
type EnvironmentKind = (typeof PRESET_ENVIRONMENT_KINDS)[number];

export const PERMISSION_LABELS: Record<PresetPermissionMode, string> = {
  "accept-edits": "Accept Edits",
  auto: "Approve for me",
  full: "Full Access",
};

const ENVIRONMENT_LABELS: Record<EnvironmentKind, string> = {
  "project-default": "Project default",
  "new-worktree": "New worktree",
  "environment-provider": "Environment provider",
};

interface MachineOption {
  id: string;
  name: string;
}

export function describePresetEnvironment(
  preset: Pick<
    Preset,
    "environmentKind" | "baseBranch" | "machineId" | "environmentProviderId"
  >,
  machines: readonly MachineOption[],
): string {
  if (preset.environmentKind === "project-default") return "Project default";
  const machine =
    preset.machineId === null
      ? "default"
      : (machines.find((entry) => entry.id === preset.machineId)?.name ??
        preset.machineId);
  if (preset.environmentKind === "environment-provider") {
    return preset.machineId === null
      ? `Provider · ${preset.environmentProviderId}`
      : `Provider · ${preset.environmentProviderId} · ${machine}`;
  }
  return `Worktree · ${preset.baseBranch ?? "default"} · ${machine}`;
}

const DEFAULT_MACHINE_VALUE = "__default-machine__";

export interface PresetDraft {
  name: string;
  providerId: string;
  modelId: string;
  reasoningLevel: ReasoningLevel;
  serviceTier: ExperimentalProviderModelPickerValue["serviceTier"];
  permissionMode: PresetPermissionMode;
  environmentKind: EnvironmentKind;
  baseBranch: string;
  machineId: string;
  environmentProviderId: string;
  instructions: string;
}

const EMPTY_PRESET_DRAFT: PresetDraft = {
  name: "",
  providerId: "",
  modelId: "",
  reasoningLevel: "medium",
  serviceTier: undefined,
  permissionMode: "auto",
  environmentKind: "project-default",
  baseBranch: "",
  machineId: "",
  environmentProviderId: "",
  instructions: "",
};

function presetDraft(preset: Preset): PresetDraft {
  return {
    name: preset.name,
    providerId: preset.providerId,
    modelId: preset.modelId,
    reasoningLevel: preset.reasoningLevel,
    serviceTier: preset.serviceTier ?? undefined,
    permissionMode: preset.permissionMode,
    environmentKind: preset.environmentKind,
    baseBranch: preset.baseBranch ?? "",
    machineId: preset.machineId ?? "",
    environmentProviderId: preset.environmentProviderId ?? "",
    instructions: preset.instructions,
  };
}

export async function savePresetDraft(
  rpc: TasksRpc,
  editing: Preset | null,
  draft: PresetDraft,
): Promise<void> {
  const kind = draft.environmentKind;
  const baseBranch = draft.baseBranch.trim();
  const machineId = draft.machineId.trim();
  const environmentProviderId = draft.environmentProviderId.trim();
  const fields = {
    name: draft.name.trim(),
    providerId: draft.providerId.trim(),
    modelId: draft.modelId.trim(),
    reasoningLevel: draft.reasoningLevel,
    serviceTier: draft.serviceTier ?? null,
    permissionMode: draft.permissionMode,
    environmentKind: draft.environmentKind,
    baseBranch:
      kind === "new-worktree" && baseBranch !== "" ? baseBranch : null,
    machineId:
      kind !== "project-default" && machineId !== "" ? machineId : null,
    environmentProviderId:
      kind === "environment-provider" && environmentProviderId !== ""
        ? environmentProviderId
        : null,
    instructions: draft.instructions,
  };
  if (editing) {
    await rpc.call("updatePreset", { presetId: editing.id, ...fields });
  } else {
    await rpc.call("createPreset", fields);
  }
}

export function PresetDialog({
  open,
  onOpenChange,
  editing,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Preset | null;
  onSave: (draft: PresetDraft) => Promise<void>;
}) {
  const [draft, setDraft] = useState<PresetDraft>(
    editing ? presetDraft(editing) : EMPTY_PRESET_DRAFT,
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const set = <K extends keyof PresetDraft>(key: K, value: PresetDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const machinesQuery = useTasksQuery("listMachines", {}, selectMachines);
  const machines = machinesQuery.data;
  const providersQuery = useTasksQuery(
    "listEnvironmentProviders",
    {},
    selectEnvironmentProviders,
  );
  const providers = providersQuery.data;
  const selectedProvider = providers?.find(
    (provider) => provider.id === draft.environmentProviderId,
  );
  const showMachine =
    draft.environmentKind === "new-worktree" ||
    (draft.environmentKind === "environment-provider" &&
      selectedProvider !== undefined &&
      selectedProvider.machineProviderId === null);

  const canSubmit =
    draft.name.trim() !== "" &&
    draft.providerId.trim() !== "" &&
    draft.modelId.trim() !== "" &&
    (draft.environmentKind !== "environment-provider" ||
      draft.environmentProviderId !== "") &&
    !submitting;
  const pickerValue: ExperimentalProviderModelPickerValue = {
    providerId: draft.providerId,
    model: draft.modelId,
    reasoningLevel: draft.reasoningLevel,
    ...(draft.serviceTier === undefined
      ? {}
      : { serviceTier: draft.serviceTier }),
  };
  const pickerRouting =
    showMachine && draft.machineId.trim() !== ""
      ? ({ kind: "host", hostId: draft.machineId.trim() } as const)
      : undefined;

  const machineField = (
    <Field label="Machine">
      <Select
        value={draft.machineId === "" ? DEFAULT_MACHINE_VALUE : draft.machineId}
        onValueChange={(value) =>
          set("machineId", value === DEFAULT_MACHINE_VALUE ? "" : value)
        }
      >
        <SelectTrigger aria-label="Machine" className="h-8">
          <SelectValue
            placeholder={machines === undefined ? "Loading…" : "Machine"}
          />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={DEFAULT_MACHINE_VALUE}>Default machine</SelectItem>
          {(machines ?? []).map((machine) => (
            <SelectItem key={machine.id} value={machine.id}>
              {machine.name}
            </SelectItem>
          ))}
          {draft.machineId !== "" &&
          !(machines ?? []).some(
            (machine) => machine.id === draft.machineId,
          ) ? (
            <SelectItem value={draft.machineId}>{draft.machineId}</SelectItem>
          ) : null}
        </SelectContent>
      </Select>
    </Field>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit preset" : "New preset"}</DialogTitle>
          <DialogDescription>
            Presets pick the provider, model, and guardrails for dispatched
            threads.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="Name">
            <Input
              autoFocus
              value={draft.name}
              placeholder="e.g. Sonnet · high"
              onChange={(event) => set("name", event.target.value)}
              className="h-8"
            />
          </Field>
          <Field label="Provider, model, and reasoning">
            <ProviderModelPicker
              value={pickerValue}
              onChange={(value) =>
                setDraft((current) => ({
                  ...current,
                  providerId: value.providerId,
                  modelId: value.model,
                  reasoningLevel: value.reasoningLevel,
                  serviceTier: value.serviceTier,
                }))
              }
              {...(pickerRouting === undefined
                ? {}
                : { routing: pickerRouting })}
              className="h-8 max-w-full"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Permissions">
              <PermissionModePicker
                providerId={draft.providerId}
                value={draft.permissionMode}
                onChange={(value) => set("permissionMode", value)}
                {...(pickerRouting === undefined
                  ? {}
                  : { routing: pickerRouting })}
                align="start"
                className="h-8 max-w-full"
              />
            </Field>
          </div>
          <Field label="Execution environment">
            <Select
              value={draft.environmentKind}
              onValueChange={(value) => {
                const kind = value as EnvironmentKind;
                setDraft((current) => ({
                  ...current,
                  environmentKind: kind,
                  baseBranch: "",
                  machineId: "",
                  environmentProviderId: "",
                }));
              }}
            >
              <SelectTrigger aria-label="Execution environment" className="h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRESET_ENVIRONMENT_KINDS.map((kind) => (
                  <SelectItem key={kind} value={kind}>
                    {ENVIRONMENT_LABELS[kind]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {draft.environmentKind === "new-worktree" ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Base branch">
                <Input
                  value={draft.baseBranch}
                  placeholder="project default base — leave empty"
                  aria-label="Base branch"
                  onChange={(event) => set("baseBranch", event.target.value)}
                  className="h-8"
                />
              </Field>
              {machineField}
            </div>
          ) : null}
          {draft.environmentKind === "environment-provider" ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Environment provider">
                <Select
                  value={draft.environmentProviderId}
                  onValueChange={(value) => {
                    const provider = providers?.find(
                      (entry) => entry.id === value,
                    );
                    setDraft((current) => ({
                      ...current,
                      environmentProviderId: value,
                      ...(provider?.machineProviderId == null
                        ? {}
                        : { machineId: "" }),
                    }));
                  }}
                >
                  <SelectTrigger
                    aria-label="Environment provider"
                    className="h-8"
                  >
                    <SelectValue
                      placeholder={
                        providers === undefined ? "Loading…" : "Provider"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {(providers ?? []).map((provider) => (
                      <SelectItem key={provider.id} value={provider.id}>
                        {provider.displayName}
                      </SelectItem>
                    ))}
                    {draft.environmentProviderId !== "" &&
                    selectedProvider === undefined ? (
                      <SelectItem value={draft.environmentProviderId}>
                        {draft.environmentProviderId}
                      </SelectItem>
                    ) : null}
                  </SelectContent>
                </Select>
              </Field>
              {showMachine ? machineField : null}
            </div>
          ) : null}
          <Field label="Instructions">
            <Textarea
              value={draft.instructions}
              placeholder="Extra instructions prepended to dispatched threads"
              onChange={(event) => set("instructions", event.target.value)}
              className="min-h-20 text-xs"
            />
          </Field>
        </div>
        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={!canSubmit}
            onClick={() => {
              setSubmitting(true);
              setError(null);
              onSave(draft)
                .then(() => onOpenChange(false))
                .catch((saveError: unknown) =>
                  setError(errorMessage(saveError)),
                )
                .finally(() => setSubmitting(false));
            }}
          >
            {editing ? "Save preset" : "Create preset"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
