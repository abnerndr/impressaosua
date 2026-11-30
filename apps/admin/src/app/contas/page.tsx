"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  createAdminUserSchema,
  type AdminUserPublic,
  type CreateAdminUser,
} from "@impressaosua/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { AdminShell } from "@/components/admin-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { adminApi } from "@/lib/api";

export default function ContasPage() {
  const queryClient = useQueryClient();
  const usersQuery = useQuery({
    queryKey: ["admin-users"],
    queryFn: adminApi.listUsers,
  });

  const form = useForm<CreateAdminUser>({
    resolver: zodResolver(createAdminUserSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      whatsapp: "",
      role: "COMMERCIAL",
      receiveQuoteAlerts: true,
      active: true,
    },
  });

  const createMutation = useMutation({
    mutationFn: adminApi.createUser,
    onSuccess: async () => {
      form.reset({
        name: "",
        email: "",
        password: "",
        whatsapp: "",
        role: "COMMERCIAL",
        receiveQuoteAlerts: true,
        active: true,
      });
      await queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: Parameters<typeof adminApi.updateUser>[1];
    }) => adminApi.updateUser(id, data),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
  });

  return (
    <AdminShell requireAdmin>
      <div className="space-y-10">
        <header className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">
            Contas internas
          </h1>
          <p className="text-sm text-muted-foreground">
            Apenas Administradores podem criar e editar contas e permissões.
          </p>
        </header>

        <section className="space-y-4">
          <h2 className="text-lg font-medium">Nova conta</h2>
          <form
            className="grid gap-4 md:grid-cols-2"
            onSubmit={form.handleSubmit((values) =>
              createMutation.mutate({
                ...values,
                whatsapp: values.whatsapp || null,
              }),
            )}
          >
            <div className="space-y-2">
              <Label htmlFor="name">Nome</Label>
              <Input id="name" {...form.register("name")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>
              <Input id="email" type="email" {...form.register("email")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Senha inicial</Label>
              <Input
                id="password"
                type="password"
                {...form.register("password")}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="whatsapp">WhatsApp</Label>
              <Input id="whatsapp" {...form.register("whatsapp")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="role">Perfil</Label>
              <select
                id="role"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                {...form.register("role")}
              >
                <option value="COMMERCIAL">Comercial</option>
                <option value="ADMIN">Administrador</option>
              </select>
            </div>
            <div className="flex items-end gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" {...form.register("receiveQuoteAlerts")} />
                Receber alertas de orçamento
              </label>
            </div>
            <div className="md:col-span-2">
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? "Criando…" : "Criar conta"}
              </Button>
              {createMutation.isError ? (
                <p className="mt-2 text-sm text-destructive">
                  {(createMutation.error as Error).message}
                </p>
              ) : null}
            </div>
          </form>
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-medium">Contas existentes</h2>
          {usersQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando…</p>
          ) : null}
          {usersQuery.isError ? (
            <p className="text-sm text-destructive">
              {(usersQuery.error as Error).message}
            </p>
          ) : null}
          <ul className="divide-y divide-border rounded-xl border border-border">
            {(usersQuery.data ?? []).map((user: AdminUserPublic) => (
              <li
                key={user.id}
                className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium">
                    {user.name}{" "}
                    <span className="text-sm font-normal text-muted-foreground">
                      · {user.role}
                    </span>
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {user.email}
                    {user.totpEnabled ? " · 2FA ativo" : " · 2FA pendente"}
                    {user.active ? "" : " · inativo"}
                    {user.receiveQuoteAlerts ? " · alertas on" : " · alertas off"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={updateMutation.isPending}
                    onClick={() =>
                      updateMutation.mutate({
                        id: user.id,
                        data: {
                          receiveQuoteAlerts: !user.receiveQuoteAlerts,
                        },
                      })
                    }
                  >
                    Toggle alertas
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={updateMutation.isPending}
                    onClick={() =>
                      updateMutation.mutate({
                        id: user.id,
                        data: {
                          role:
                            user.role === "ADMIN" ? "COMMERCIAL" : "ADMIN",
                        },
                      })
                    }
                  >
                    Alternar perfil
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={updateMutation.isPending}
                    onClick={() =>
                      updateMutation.mutate({
                        id: user.id,
                        data: { active: !user.active },
                      })
                    }
                  >
                    {user.active ? "Desativar" : "Ativar"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </AdminShell>
  );
}
