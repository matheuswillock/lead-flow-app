import { createFilterQuery, createFilterRule, flattenFilterRules } from "@/components/reui/filters/filters-query";
import type { FilterQuery, FilterRule } from "@/components/reui/filters/filters-types";
import { isDateRangeValue, type DateRangeValue } from "../filterOptionRenderers";

export function makeRule(
  path: string[],
  operator: string,
  value: unknown,
  idPrefix = "rule"
): FilterRule {
  return createFilterRule({
    id: `${idPrefix}:${path.join(".")}`,
    path,
    operator,
    value,
  });
}

export function buildQueryFromRules(rules: FilterRule[]): FilterQuery {
  return createFilterQuery(rules, "and", "root");
}

export function getFlatRules(query: FilterQuery): FilterRule[] {
  return flattenFilterRules(query);
}

export function findRuleByPath(
  rules: readonly FilterRule[],
  targetPath: readonly string[]
): FilterRule | undefined {
  const key = targetPath.join(".");
  return rules.find((rule) => rule.path.join(".") === key);
}

export function extractMultiStringValues(
  rules: readonly FilterRule[],
  targetPath: readonly string[]
): string[] {
  const rule = findRuleByPath(rules, targetPath);
  if (!rule || !rule.operator) return [];
  if (Array.isArray(rule.value)) {
    return rule.value.filter((item): item is string => typeof item === "string" && item.length > 0);
  }
  if (typeof rule.value === "string" && rule.value.length > 0) {
    return [rule.value];
  }
  return [];
}

export function extractSingleStringValue(
  rules: readonly FilterRule[],
  targetPath: readonly string[]
): string {
  const rule = findRuleByPath(rules, targetPath);
  if (!rule || !rule.operator) return "";
  if (typeof rule.value === "string") return rule.value;
  if (Array.isArray(rule.value) && typeof rule.value[0] === "string") {
    return rule.value[0];
  }
  return "";
}

export function extractBooleanFlag(
  rules: readonly FilterRule[],
  targetPath: readonly string[]
): boolean {
  const rule = findRuleByPath(rules, targetPath);
  if (!rule || !rule.operator) return false;
  return rule.value === true;
}

export function extractDateRangePair(
  rules: readonly FilterRule[],
  targetPath: readonly string[]
): DateRangeValue {
  const rule = findRuleByPath(rules, targetPath);
  if (!rule || !rule.operator || !isDateRangeValue(rule.value)) {
    return { from: "", to: "" };
  }
  return {
    from: rule.value.from || "",
    to: rule.value.to || "",
  };
}

export function extractActivePathKeys(query: FilterQuery): Set<string> {
  return new Set(flattenFilterRules(query).map((rule) => rule.path.join(".")));
}
