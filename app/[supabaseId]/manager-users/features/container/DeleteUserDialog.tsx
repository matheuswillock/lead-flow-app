"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/reui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/reui/dialog";
import { MEMBER_REMOVAL_LEADS_NOTICE } from "@/lib/leads/lead-deletion-copy";
import { ManagerUser } from "../types";

interface DeleteUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  user?: ManagerUser | null;
  loading?: boolean;
}

export function DeleteUserDialog({
  open,
  onOpenChange,
  onConfirm,
  user,
  loading = false,
}: DeleteUserDialogProps) {
  if (!user) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="text-destructive">Remover Usuário</DialogTitle>
          <DialogDescription>
            Tem certeza de que deseja remover o usuário{" "}
            <span className="font-semibold">{user.fullName || user.email}</span>?
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-4">
          <p className="text-sm text-muted-foreground">
            O usuário sai do time e perde acesso a todas as funcionalidades. {MEMBER_REMOVAL_LEADS_NOTICE}
          </p>
          {(user.role === "manager" || user.role === "backoffice") && (
            <p className="text-sm text-orange-600 dark:text-orange-400">
              ⚠️ Atenção: Este usuário possui nível de gestão e pode ter operators associados.
            </p>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
            className="cursor-pointer font-medium"
          >
            Cancelar
          </Button>
          <Button
            onClick={onConfirm}
            disabled={loading}
            className="h-9 font-medium border-foreground/20 hover:border-red-400 border-1 bg-transparent hover:bg-red-500 text-red-500 hover:text-white cursor-pointer"
          >
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {loading ? "Removendo..." : "Remover Usuário"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
