import { Button, Input, Picker, Text, View } from "@tarojs/components";
import { useState } from "react";
import { validSupplyOption } from "../../../../packages/contracts/src/supply-workflow";

type Props = {
  label: "用途" | "物资";
  standard: string[];
  custom: string[];
  value: string;
  disabled: boolean;
  choose: (value: string) => void;
  add: (value: string) => void;
  remove: (value: string) => void;
};
export function CustomChoicePicker({
  label,
  standard,
  custom,
  value,
  disabled,
  choose,
  add,
  remove,
}: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const options = [...standard, ...custom];
  function create() {
    const key = name.trim();
    if (!validSupplyOption(key, label === "用途" ? "purpose" : "catalog") || key === "自定义选项")
      return setError("请输入有效且不同于内置选项的名称。");
    if (custom.some((s) => s.toLowerCase() === key.toLowerCase()))
      return setError("此选项已存在。");
    if (custom.length >= 40) return setError("最多可添加 40 个选项。");
    add(key);
    setOpen(false);
  }
  return (
    <View>
      <Picker
        mode="selector"
        disabled={disabled}
        range={[...options, "自定义选项"]}
        value={Math.max(0, options.indexOf(value))}
        onChange={(e) => {
          const index = Number(e.detail.value);
          if (index === options.length) {
            setName("");
            setError("");
            setOpen(true);
          } else if (options[index] !== undefined) choose(options[index]!);
        }}
      >
        <View className="mini-field">
          {label}：{value}
        </View>
      </Picker>
      {open && !disabled && (
        <View className="choice-shade">
          <View className="choice-dialog" ariaRole="dialog" ariaLabel={label + "自定义选项"}>
            <Text className="mini-supply-subtitle">{label}自定义选项</Text>
            <Input
              className="mini-field"
              ariaLabel={"新增" + label + "名称"}
              placeholder={"输入新的" + label + "名称"}
              value={name}
              maxlength={label === "用途" ? 40 : 80}
              onInput={(e) => setName(e.detail.value)}
            />
            {error && <Text aria-live="polite">{error}</Text>}
            <Button onClick={create}>添加并选用</Button>
            {custom.map((item) => (
              <View className="mini-choice-row" key={item}>
                <Text>{item}</Text>
                <Button
                  ariaLabel={"删除" + item}
                  className="mini-danger"
                  onClick={() => remove(item)}
                >
                  删除
                </Button>
              </View>
            ))}
            <Button onClick={() => setOpen(false)}>关闭</Button>
          </View>
        </View>
      )}
    </View>
  );
}
