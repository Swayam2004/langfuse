import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogBody,
  DialogFooter,
} from "@/src/components/ui/dialog";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "@/src/components/ui/tabs";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Textarea } from "@/src/components/ui/textarea";
import { Label } from "@/src/components/ui/label";
import useProjectIdFromURL from "@/src/hooks/useProjectIdFromURL";
import { api } from "@/src/utils/api";
import { showErrorToast } from "@/src/features/notifications/showErrorToast";
import { showSuccessToast } from "@/src/features/notifications/showSuccessToast";
import {
  parseSkillPackage,
  sha256Base64,
} from "@/src/features/skills/lib/skillPackage";

type FormState = {
  name: string;
  description: string;
  category: string;
  frameworks: string;
  sourceUrl: string;
  content: string;
};

const EMPTY_FORM: FormState = {
  name: "",
  description: "",
  category: "",
  frameworks: "",
  sourceUrl: "",
  content: "",
};

export function AddSkillDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const projectId = useProjectIdFromURL() ?? "";
  const utils = api.useUtils();
  const [tab, setTab] = useState<"manual" | "import">("manual");
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const createSkill = api.skills.create.useMutation();
  const requestUpload = api.skills.requestUpload.useMutation();
  const confirmUpload = api.skills.confirmUpload.useMutation();

  const resetAndClose = () => {
    setForm(EMPTY_FORM);
    setZipFile(null);
    setTab("manual");
    onOpenChange(false);
  };

  const handleFileSelect = async (file: File) => {
    setIsParsing(true);
    try {
      const parsed = await parseSkillPackage(file);
      setZipFile(file);
      setForm((prev) => ({
        ...prev,
        name: parsed.frontmatter.name ?? prev.name,
        description: parsed.frontmatter.description ?? prev.description,
        content: parsed.content,
      }));
    } catch (error) {
      showErrorToast(
        "Could not parse .skill package",
        error instanceof Error ? error.message : "Unknown error",
      );
      setZipFile(null);
    } finally {
      setIsParsing(false);
    }
  };

  const frameworksList = form.frameworks
    .split(",")
    .map((f) => f.trim())
    .filter(Boolean);

  const isValid =
    form.name.trim().length > 0 &&
    /^[a-z0-9-]+$/.test(form.name.trim()) &&
    form.description.trim().length > 0 &&
    form.category.trim().length > 0;

  const handleSubmit = async () => {
    if (!isValid || !projectId) return;
    setIsSubmitting(true);
    try {
      if (tab === "import" && zipFile) {
        const bytes = await zipFile.arrayBuffer();
        const sha256Hash = await sha256Base64(bytes);
        const { skillId, uploadUrl } = await requestUpload.mutateAsync({
          projectId,
          name: form.name.trim(),
          description: form.description.trim(),
          category: form.category.trim(),
          frameworks: frameworksList,
          sourceUrl: form.sourceUrl.trim() || null,
          content: form.content.trim() || null,
          sha256Hash,
          contentLength: bytes.byteLength,
        });

        if (uploadUrl) {
          // Must match the headers signed into the presigned URL
          // (StorageService.getSignedUploadUrl's SignedHeaders), or the
          // storage provider rejects the PUT as a signature mismatch.
          const putResponse = await fetch(uploadUrl, {
            method: "PUT",
            headers: {
              "Content-Type": "application/zip",
              "x-amz-checksum-sha256": sha256Hash,
            },
            body: zipFile,
          });
          await confirmUpload.mutateAsync({
            projectId,
            skillId,
            httpStatus: putResponse.status,
          });
          if (!putResponse.ok) {
            throw new Error(`Package upload failed (${putResponse.status})`);
          }
        }
      } else {
        await createSkill.mutateAsync({
          projectId,
          name: form.name.trim(),
          description: form.description.trim(),
          category: form.category.trim(),
          frameworks: frameworksList,
          sourceUrl: form.sourceUrl.trim() || null,
        });
      }

      showSuccessToast({
        title: "Skill added",
        description: `"${form.name.trim()}" is now in the Skills Registry.`,
      });
      await utils.skills.all.invalidate();
      resetAndClose();
    } catch (error) {
      showErrorToast(
        "Failed to add skill",
        error instanceof Error ? error.message : "Unknown error",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => (next ? null : resetAndClose())}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add Skill</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <Tabs
            value={tab}
            onValueChange={(v) => setTab(v as "manual" | "import")}
          >
            <TabsList>
              <TabsTrigger value="manual">Manual</TabsTrigger>
              <TabsTrigger value="import">Import from .zip</TabsTrigger>
            </TabsList>
            <TabsContent value="import" className="mt-3">
              <Label htmlFor="skill-zip">Skill package (.zip)</Label>
              <Input
                id="skill-zip"
                type="file"
                accept=".zip"
                disabled={isParsing}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    handleFileSelect(file);
                  }
                }}
              />
              {isParsing && (
                <p className="text-muted-foreground mt-1 text-xs">
                  Parsing SKILL.md…
                </p>
              )}
              {zipFile && !isParsing && (
                <p className="text-muted-foreground mt-1 text-xs">
                  Parsed {zipFile.name} — review and fill in the fields below.
                </p>
              )}
            </TabsContent>
          </Tabs>
          <div className="mt-3 flex flex-col gap-3">
            <div>
              <Label htmlFor="skill-name">Name</Label>
              <Input
                id="skill-name"
                value={form.name}
                placeholder="web-search"
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, name: e.target.value }))
                }
              />
              <p className="text-muted-foreground mt-1 text-xs">
                Lowercase letters, digits, and hyphens only.
              </p>
            </div>
            <div>
              <Label htmlFor="skill-description">Description</Label>
              <Textarea
                id="skill-description"
                value={form.description}
                rows={3}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, description: e.target.value }))
                }
              />
            </div>
            <div>
              <Label htmlFor="skill-category">Category</Label>
              <Input
                id="skill-category"
                value={form.category}
                placeholder="Research, Retrieval, Planning, Tool Use, …"
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, category: e.target.value }))
                }
              />
            </div>
            <div>
              <Label htmlFor="skill-frameworks">Frameworks</Label>
              <Input
                id="skill-frameworks"
                value={form.frameworks}
                placeholder="LangGraph, Strands (comma-separated)"
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, frameworks: e.target.value }))
                }
              />
            </div>
            <div>
              <Label htmlFor="skill-source-url">Source URL (optional)</Label>
              <Input
                id="skill-source-url"
                value={form.sourceUrl}
                placeholder="https://…"
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, sourceUrl: e.target.value }))
                }
              />
            </div>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={resetAndClose}>
            Cancel
          </Button>
          <Button
            disabled={
              !isValid || isSubmitting || (tab === "import" && !zipFile)
            }
            loading={isSubmitting}
            onClick={() => {
              handleSubmit();
            }}
          >
            Add Skill
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
