"use client";

import { GraduationCap, LayoutGrid, UsersRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  parseDirectoryPayload,
  type DirectoryPayload,
} from "../../../../../../packages/contracts/src/campus-directory";

export function InstitutionOverviewPanel({ directoryEnabled }: { directoryEnabled: boolean }) {
  const [directory, setDirectory] = useState<DirectoryPayload>();
  const [failure, setFailure] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!directoryEnabled) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/admin/directory", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error();
        const parsed = parseDirectoryPayload((await response.json()).data);
        if (!parsed) throw new Error();
        if (!controller.signal.aborted) setDirectory(parsed);
      } catch {
        if (!controller.signal.aborted) setFailure(true);
      }
    })();
    return () => controller.abort();
  }, [directoryEnabled, revision]);

  const classes = directory?.classes.filter((row) => row.status === "ACTIVE") ?? [];
  const students = directory?.students.filter((row) => row.record_status === "ACTIVE") ?? [];
  const teachers = directory?.staff.filter((row) => row.account_status === "ACTIVE" && row.work_status !== "INACTIVE") ?? [];
  const total = students.length + teachers.length;
  const chartAngle = total ? Math.round(students.length * 360 / total) : 0;

  return (
    <>
      <header data-page-hero>
        <h1>校区概览</h1>
        <p>{directoryEnabled && directory ? directory.campus.name : "从侧栏选择已授权的校区。"}</p>
      </header>
      {!directoryEnabled || !directory ? (
        <section className="workspace-card" aria-live="polite">
          <p>{!directoryEnabled ? "当前授权范围内暂未开放校区概览。" : failure ? "暂时无法读取校区资料。" : "正在读取校区概况…"}</p>
          {directoryEnabled && failure && <button type="button" onClick={() => { setFailure(false); setRevision((value) => value + 1); }}>重新读取</button>}
        </section>
      ) : (
        <>
          <dl className="campus-overview-stats" aria-label="校区人数与班级">
            <div className="workspace-card"><dt><LayoutGrid aria-hidden="true" size={19} />在用班级</dt><dd>{classes.length} 个</dd></div>
            <div className="workspace-card"><dt><GraduationCap aria-hidden="true" size={19} />在园学生</dt><dd>{students.length} 人</dd></div>
            <div className="workspace-card"><dt><UsersRound aria-hidden="true" size={19} />在职老师</dt><dd>{teachers.length} 人</dd></div>
          </dl>
          <section className="workspace-card" aria-labelledby="campus-composition">
            <h2 id="campus-composition">校区人员构成</h2>
            <div className="campus-composition">
              {total > 0 && <div aria-hidden="true" className="campus-composition-chart" style={{ backgroundImage: "conic-gradient(#366745 " + chartAngle + "deg, #a9ce60 0)" }} />}
              <dl>
                <div><dt>在园学生</dt><dd>{students.length} 人</dd></div>
                <div><dt>在职老师</dt><dd>{teachers.length} 人</dd></div>
              </dl>
            </div>
          </section>
          <section className="workspace-card" aria-labelledby="campus-classes">
            <div className="workspace-card-heading">
              <h2 id="campus-classes">班级与负责老师</h2>
              <Link className="workspace-button" href="/admin/classes" prefetch={false}>查看班级清单</Link>
            </div>
            {classes.length > 0 ? (
              <div className="workspace-table-scroll">
                <table className="workspace-table">
                  <thead><tr><th scope="col">班级</th><th scope="col">负责老师</th><th scope="col">在园人数</th></tr></thead>
                  <tbody>{classes.map((item) => (
                    <tr key={item.name}>
                      <th scope="row">{item.display_name ?? item.name}</th>
                      <td data-label="负责老师">{teachers.filter((teacher) => teacher.classes.includes(item.name)).map((teacher) => teacher.name).join("、") || "待分配"}</td>
                      <td data-label="在园人数">{students.filter((student) => student.class_ref === item.name).length} 人</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <p>当前校区暂无班级。</p>}
          </section>
        </>
      )}
    </>
  );
}
