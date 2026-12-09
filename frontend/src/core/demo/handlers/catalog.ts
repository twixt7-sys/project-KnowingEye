import {
  type Ctx,
  type DemoReply,
  bodyObject,
  created,
  fail,
  invalid,
  noContent,
  notFound,
  ok,
  paginate,
  requireAdmin,
  toBool,
  toInt,
  toStr,
} from "../http";
import { isoAt } from "../logic";
import { type Route, route } from "../route";
import { nextId } from "../store";

const activeOnly = (ctx: Ctx) =>
  ["1", "true", "True"].includes(ctx.req.query.get("active_only") ?? "");

const listDepartments = (ctx: Ctx): DemoReply => {
  let rows = [...ctx.store.departments].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  if (activeOnly(ctx)) rows = rows.filter((d) => d.is_active);
  return ok(paginate(rows, ctx.req.query));
};

const createDepartment = (ctx: Ctx): DemoReply => {
  requireAdmin(ctx);
  const body = bodyObject(ctx.req);
  const name = toStr(body.name).trim();
  const abbreviation = toStr(body.abbreviation).trim().toUpperCase();
  if (!name) invalid({ name: "This field is required." });
  if (!abbreviation) invalid({ abbreviation: "This field is required." });
  if (
    ctx.store.departments.some((d) => d.abbreviation.toLowerCase() === abbreviation.toLowerCase())
  ) {
    invalid({ abbreviation: "A department with this abbreviation already exists." });
  }
  const now = isoAt(ctx.now);
  const dept = {
    id: nextId(ctx.store, "department"),
    name,
    abbreviation,
    is_active: body.is_active === undefined ? true : toBool(body.is_active, true),
    sort_order: toInt(body.sort_order, ctx.store.departments.length + 1),
    created_at: now,
    updated_at: now,
  };
  ctx.store.departments.push(dept);
  return created(dept);
};

const patchDepartment = (ctx: Ctx): DemoReply => {
  requireAdmin(ctx);
  const dept = ctx.store.departments.find((d) => d.id === Number(ctx.params[0]));
  if (!dept) notFound();
  const target = dept as NonNullable<typeof dept>;
  const body = bodyObject(ctx.req);
  if ("name" in body) target.name = toStr(body.name).trim() || target.name;
  if ("abbreviation" in body)
    target.abbreviation = toStr(body.abbreviation).trim().toUpperCase() || target.abbreviation;
  if ("is_active" in body) target.is_active = toBool(body.is_active, true);
  if ("sort_order" in body) target.sort_order = toInt(body.sort_order, target.sort_order ?? 0);
  target.updated_at = isoAt(ctx.now);
  return ok(target);
};

const deleteDepartment = (ctx: Ctx): DemoReply => {
  requireAdmin(ctx);
  const id = Number(ctx.params[0]);
  if (!ctx.store.departments.some((d) => d.id === id)) notFound();
  if (ctx.store.exams.some((e) => e.department_ids.includes(id))) {
    fail(400, "Cannot delete a department that has exams. Deactivate it instead.");
  }
  ctx.store.departments = ctx.store.departments.filter((d) => d.id !== id);
  return noContent();
};

const listCategories = (ctx: Ctx): DemoReply => {
  let rows = [...ctx.store.categories].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  if (activeOnly(ctx)) rows = rows.filter((c) => c.is_active);
  return ok(paginate(rows, ctx.req.query));
};

const createCategory = (ctx: Ctx): DemoReply => {
  requireAdmin(ctx);
  const body = bodyObject(ctx.req);
  const name = toStr(body.name).trim();
  const slug = toStr(body.slug).trim() || name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  if (!name) invalid({ name: "This field is required." });
  if (ctx.store.categories.some((c) => c.slug === slug))
    invalid({ slug: "A category with this slug already exists." });
  const now = isoAt(ctx.now);
  const category = {
    id: nextId(ctx.store, "category"),
    name,
    slug,
    description: toStr(body.description),
    is_active: true,
    sort_order: ctx.store.categories.length + 1,
    created_at: now,
    updated_at: now,
  };
  ctx.store.categories.push(category);
  return created(category);
};

const patchCategory = (ctx: Ctx): DemoReply => {
  requireAdmin(ctx);
  const category = ctx.store.categories.find((c) => c.id === Number(ctx.params[0]));
  if (!category) notFound();
  const target = category as NonNullable<typeof category>;
  const body = bodyObject(ctx.req);
  if ("name" in body) target.name = toStr(body.name).trim() || target.name;
  if ("description" in body) target.description = toStr(body.description);
  if ("is_active" in body) target.is_active = toBool(body.is_active, true);
  target.updated_at = isoAt(ctx.now);
  return ok(target);
};

const deleteCategory = (ctx: Ctx): DemoReply => {
  requireAdmin(ctx);
  const id = Number(ctx.params[0]);
  if (ctx.store.exams.some((e) => e.category_id === id)) {
    fail(400, "Cannot delete a category that has exams. Deactivate it instead.");
  }
  ctx.store.categories = ctx.store.categories.filter((c) => c.id !== id);
  return noContent();
};

export const catalogRoutes: Route[] = [
  route("GET", "/departments/", listDepartments),
  route("POST", "/departments/", createDepartment),
  route("PATCH", "/departments/{n}/", patchDepartment),
  route("PUT", "/departments/{n}/", patchDepartment),
  route("DELETE", "/departments/{n}/", deleteDepartment),
  route("GET", "/categories/", listCategories),
  route("POST", "/categories/", createCategory),
  route("PATCH", "/categories/{n}/", patchCategory),
  route("PUT", "/categories/{n}/", patchCategory),
  route("DELETE", "/categories/{n}/", deleteCategory),
];
