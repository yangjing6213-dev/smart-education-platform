"use client";

import { validReportNote } from "@student-care/contracts";
import styles from "./daily/staff-daily.module.css";

export function ReportNoteField({
  label,
  value = "",
  required,
  disabled,
  onChange,
}: {
  label: "学园反馈" | "补充说明";
  value?: string | undefined;
  required: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const error = validReportNote(value, required)
    ? ""
    : !value.trim()
      ? "请说明自定义选项或补充安排。"
      : "请去除链接、长串号码或特殊控制字符。";
  return (
    <label className={styles.field}>
      <span>
        {label}
        {required ? "（必填）" : ""}
      </span>
      <textarea
        aria-label={label}
        name="reportNote"
        value={value}
        maxLength={500}
        rows={4}
        disabled={disabled}
        required={required}
        placeholder={
          label === "学园反馈"
            ? "写下孩子本月的进步和建议，审核发布后家长可见"
            : "补充工作内容、后续安排等，仅供内部查看"
        }
        ref={(node) => {
          node?.setCustomValidity(error);
        }}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
      <small className={styles.note}>
        请注明自定义项对应的栏目，避免填写姓名、联系方式等隐私。{value.length}/500
      </small>
    </label>
  );
}
