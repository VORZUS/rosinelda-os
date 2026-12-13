import type {
  HTMLAttributes,
  TableHTMLAttributes,
  ThHTMLAttributes,
  TdHTMLAttributes,
} from "react";

import { cn } from "./cn";

interface TableProps extends TableHTMLAttributes<HTMLTableElement> {
  caption: string;
}

export function Table({
  caption,
  className,
  ...props
}: TableProps) {
  return (
    <div
      aria-label={caption}
      className="w-full overflow-x-auto rounded-b-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      role="region"
      tabIndex={0}
    >
      <table
        className={cn("w-full border-collapse text-left text-sm", className)}
        {...props}
      >
        <caption className="sr-only">{caption}</caption>
      </table>
    </div>
  );
}

export function TableHeader({
  className,
  ...props
}: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead
      className={cn("bg-surface-muted text-xs text-muted", className)}
      {...props}
    />
  );
}

export function TableBody({
  className,
  ...props
}: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={className} {...props} />;
}

export function TableRow({
  className,
  ...props
}: HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn("border-b border-border last:border-b-0", className)}
      {...props}
    />
  );
}

export function TableHead({
  className,
  ...props
}: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn("whitespace-nowrap px-4 py-3 font-medium", className)}
      scope="col"
      {...props}
    />
  );
}

export function TableCell({
  className,
  ...props
}: TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn("px-4 py-4 align-middle text-foreground", className)}
      {...props}
    />
  );
}

interface TableEmptyProps extends TdHTMLAttributes<HTMLTableCellElement> {
  colSpan: number;
}

export function TableEmpty({
  children,
  className,
  colSpan,
  ...props
}: TableEmptyProps) {
  return (
    <tr>
      <td
        className={cn("px-4 py-12 text-center text-muted", className)}
        colSpan={colSpan}
        {...props}
      >
        {children}
      </td>
    </tr>
  );
}
