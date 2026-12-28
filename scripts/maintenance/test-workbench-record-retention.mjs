import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";

// The caller creates a fresh, local PostgreSQL database with the project's migrations.
export function testRetention({db, sql}) {
  assert.match(db, /^qa20_[a-f0-9]{12}$/u);
  const query = (statement, options) => sql(db, statement, options);
  assert.equal(query("SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()"), "SYNTHETIC_ONLY");
  assert.equal(query("SELECT count(*) FROM tenants"), "0");
  const maintenance = readFileSync(new URL("./workbench-record-retention.sql", import.meta.url), "utf8");
  const apply = ["-v", "apply_retention=true", "-v", "expected_database=" + db];
  const id = () => "'" + randomUUID() + "'";
  const tenant=id(), campus=id(), student=id(), user=id(), staff=id();
  const aged = (months) => `(current_timestamp - interval '${months} months')`;
  const list = (table, where="true") => query(`SELECT count(*) FROM public.${table} WHERE ${where}`);
  query(`BEGIN;
    INSERT INTO tenants(id,name,slug,status) VALUES(${tenant},'模拟机构','retention-test','ACTIVE');
    INSERT INTO campuses(tenant_id,id,name,status) VALUES(${tenant},${campus},'模拟校区','ACTIVE');
    INSERT INTO users(id,status) VALUES(${user},'ACTIVE');
    INSERT INTO memberships(tenant_id,id,user_id,status,role,updated_at)
      VALUES(${tenant},${staff},${user},'ACTIVE','STAFF',now());
    INSERT INTO membership_campuses(tenant_id,campus_id,membership_id) VALUES(${tenant},${campus},${staff});
    INSERT INTO campus_classes(tenant_id,campus_id,class_ref) VALUES(${tenant},${campus},'模拟班');
    INSERT INTO students(tenant_id,campus_id,id,class_ref,status,display_ref)
      VALUES(${tenant},${campus},${student},'模拟班','ACTIVE','模拟学生');
    COMMIT;`);

  const oldNote=id(), retainedNote=id(), freshNote=id();
  const notes = [[oldNote,"homework",8],[retainedNote,"trail",8],[freshNote,"trail",4]];
  for (const [note,kind,months] of notes) {
    query(`INSERT INTO growth_trail_notes(tenant_id,campus_id,id,class_ref,author_id,day,content,excerpt,media_count,kind,published_at,updated_at)
      VALUES(${tenant},${campus},${note},'模拟班',${staff},${aged(months)}::date,'[{"text":"模拟文字"}]','模拟文字',0,'${kind}',${aged(months)},${aged(months)})`);
  }
  for (const [note,months] of [[oldNote,7],[retainedNote,7],[retainedNote,1]]) {
    query(`INSERT INTO growth_trail_comments(tenant_id,campus_id,note_id,id,author_id,is_staff,body,created_at)
      VALUES(${tenant},${campus},${note},${id()},${staff},true,'模拟回复',${aged(months)})`);
  }
  for (const [note,months] of [[oldNote,8],[retainedNote,8],["NULL",8],["NULL",1]]) {
    query(`INSERT INTO growth_trail_media(tenant_id,campus_id,id,author_id,class_ref,note_id,mime,size_bytes,received,updated_at)
      VALUES(${tenant},${campus},${id()},${staff},'模拟班',${note},'image/png',4,4,${aged(months)})`);
  }

  // Six months applies to closed requests. Age alone must never erase an open request.
  for (const status of ["CANCELLED","DRAFT"]) {
    query(`INSERT INTO supply_requests(tenant_id,campus_id,class_ref,catalog,quantity,purpose,status,created_by_membership_id,created_at,updated_at)
      VALUES(${tenant},${campus},'模拟班','STATIONERY_SET',1,'CLASS_ACTIVITY','${status}',${staff},${aged(9)},${aged(8)})`);
  }
  const retiredNotice=id(), recentlyDelivered=id(), oldBinding=id(), parent=id();
  for (const notice of [retiredNotice,recentlyDelivered]) {
    query(`INSERT INTO notices(tenant_id,campus_id,id,template_code,target,status,published,created_by_membership_id,published_at,created_at,updated_at)
      VALUES(${tenant},${campus},${notice},'INSTITUTION_ANNOUNCEMENT','INSTITUTION','PUBLISHED',true,${staff},${aged(9)},${aged(9)},${aged(9)})`);
  }
  // Reproduce the passage of eight months without changing the clock of the database host.
  query(`UPDATE operational_message_events SET occurred_at=${aged(8)} WHERE entity_id=${retiredNotice};
    INSERT INTO users(id,status) VALUES(${parent},'ACTIVE');
    INSERT INTO binding_applications(tenant_id,campus_id,id,applicant_user_id,onboarding_scope_ref,student_candidate_ref,status,version,reviewed_by_membership_id,reviewed_at,created_at,updated_at)
      VALUES(${tenant},${campus},${oldBinding},${parent},${id()},${student},'APPROVED',1,${staff},${aged(8)},${aged(9)},${aged(8)});
    INSERT INTO guardian_relationships(tenant_id,campus_id,id,binding_application_id,guardian_user_id,student_id,status,version,approved_by_membership_id,approved_at,updated_at)
      VALUES(${tenant},${campus},${id()},${oldBinding},${parent},${student},'ACTIVE',1,${staff},${aged(8)},${aged(8)});
    UPDATE operational_message_events SET occurred_at=${aged(8)} WHERE entity_id=${oldBinding};`);
  // This version was acknowledged eight months ago, before its source event expired.
  query(`INSERT INTO notice_receipts(tenant_id,campus_id,notice_id,guardian_user_id,version,status,updated_at)
    VALUES(${tenant},${campus},${retiredNotice},${parent},1,'ACKNOWLEDGED',${aged(8)})`);
  const option=id(), award=id();
  query(`INSERT INTO campus_point_options(tenant_id,campus_id,id,kind,label,points,active,version,updated_by_membership_id)
      VALUES(${tenant},${campus},${option},'AWARD','模拟积分项目',10,true,1,${staff});
    INSERT INTO campus_point_events(tenant_id,campus_id,id,student_id,option_id,option_version,kind,label,delta,actor_membership_id,created_at) VALUES
      (${tenant},${campus},${award},${student},${option},1,'AWARD','模拟奖励',10,${staff},${aged(9)}),
      (${tenant},${campus},${id()},${student},${option},1,'REDEEM','模拟兑换',-3,${staff},${aged(1)});
    INSERT INTO campus_point_event_corrections(tenant_id,campus_id,id,event_id,revision,points,actor_membership_id,created_at)
      VALUES(${tenant},${campus},${id()},${award},1,7,${staff},${aged(8)});`);
  const total = () => query(`SELECT score,balance FROM campus_point_totals WHERE student_id=${student}`);
  assert.equal(total(), "7|4");
  const grants = readFileSync(new URL("../../docs/operations/workbench-record-retention-privileges.sql",import.meta.url),"utf8")
    .replaceAll("enhe_trial_app_a1485","txqa_runtime");
  query("GRANT SELECT ON campus_effective_point_events,campus_point_events,campus_point_event_corrections TO txqa_runtime");
  query(grants);
  const roleTotals = () => query("SET ROLE txqa_runtime; SELECT score,balance FROM campus_point_totals");
  assert.equal(roleTotals(), "7|4");
  assert.equal(query("SELECT has_table_privilege('txqa_runtime','campus_point_opening_totals','UPDATE')"), "f");

  const expiredStarred=id(), expiredUnstarred=id(), activeStarred=id(), recentUsage=id();
  for (const [item, favorite, expired, used] of [
    [expiredStarred, true, true, false], [expiredUnstarred, false, true, false],
    [activeStarred, true, false, false], [recentUsage, true, true, true],
  ]) {
    const endDate = expired ? aged(9) : "(current_date + 20)";
    query(`INSERT INTO staff_library_items(tenant_id,campus_id,id,kind,title,summary,body,category,grade,subject,tags,scope,expires_on)
      VALUES(${tenant},${campus},${item},'RESOURCE','模拟资料','模拟摘要','模拟正文','','','',ARRAY[]::text[],'CAMPUS',${endDate}::date);
      INSERT INTO staff_library_activity(tenant_id,campus_id,item_id,membership_id,favorite,last_used_at)
      VALUES(${tenant},${campus},${item},${staff},${favorite},${used ? aged(1) : "NULL"});
      UPDATE operational_message_events SET occurred_at=${aged(9)} WHERE source='LIBRARY' AND entity_id=${item};`);
  }

  const oldBill=id(), freshBill=id(), unpaidBill=id(), noLedger=id(), recentPayment=id(), refundPending=id();
  const correctedBill=id();
  const expiredSettled=id(), expiredAvailable=id(), expiredUnpaid=id();
  for (const [bill,status,months] of [[expiredSettled,"EXPIRED",15],[expiredAvailable,"AVAILABLE",15],[expiredUnpaid,"EXPIRED",15],[oldBill,"PAID",15],[freshBill,"PAID",8],[unpaidBill,"AVAILABLE",15],
                                      [noLedger,"PAID",15],[recentPayment,"PAID",15],[refundPending,"PAID",15], [correctedBill,"EXPIRED",16]]) {
    query(`INSERT INTO fee_documents(tenant_id,campus_id,id,student_id,document_type,title,period,amount_minor,
      valid_from,valid_to,status,summary,created_by_membership_id,created_at,updated_at)
      VALUES(${tenant},${campus},${bill},${student},'BILL','模拟缴费',to_char(${aged(months)},'YYYY-MM'),100,
      ${aged(months)}::date,${aged(months)}::date,'${status}','模拟缴费测试',${staff},${aged(months)},${aged(months)})`);
    if (bill === noLedger || bill === expiredUnpaid) continue;
    const entries = [["CHARGE",100,months]];
    if (bill !== unpaidBill) entries.push(["PAYMENT",100,bill === recentPayment ? 1 : months]);
    if (bill === refundPending) entries.push(["REFUND",10,months]);
    for (const [type,amount,entryAge] of entries) {
      query(`INSERT INTO fee_ledger_entries(tenant_id,campus_id,document_id,student_id,entry_type,amount_minor,
        period,occurred_on,created_by_membership_id,created_at)
        VALUES(${tenant},${campus},${bill},${student},'${type}',${amount},to_char(${aged(entryAge)},'YYYY-MM'),
        ${aged(entryAge)}::date,${staff},${aged(entryAge)})`);
    }
    if ([oldBill, freshBill, correctedBill].includes(bill)) {
      query(`INSERT INTO fee_settlement_events (tenant_id,campus_id,document_id,document_version,payment_id,
        actor_membership_id,action,occurred_at)
        SELECT tenant_id,campus_id,document_id,2,id,${staff},'SETTLED',${aged(months)}
        FROM fee_ledger_entries WHERE document_id=${bill} AND entry_type='PAYMENT'`);
      if (bill === correctedBill) {
        query(`INSERT INTO fee_settlement_events (tenant_id,campus_id,document_id,document_version,payment_id,
          actor_membership_id,action,reason,occurred_at)
          SELECT tenant_id,campus_id,document_id,3,id,${staff},'CORRECTED','模拟更正',${aged(15)}
          FROM fee_ledger_entries WHERE document_id=${bill} AND entry_type='PAYMENT'`);
      }
    }
  }
  assert.equal(query("SELECT (date '2025-08-31' + interval '6 months')::date = date '2026-02-28'"), "t");
  const snapshot = () => [list("growth_trail_notes"),list("growth_trail_media"),list("fee_documents"),list("fee_settlement_events"),list("staff_library_activity"),list("staff_library_items"),list("campus_point_events"),total()];
  const before = snapshot();
  const preview = query(maintenance);
  assert.match(preview, /(?:public\.)?growth_trail_notes\|1(?:\r?\n|$)/);
  assert.match(preview, /(?:public\.)?fee_documents\|3(?:\r?\n|$)/);
  assert.deepEqual(snapshot(), before, "preview must leave every row intact");
  assert.throws(() => query(maintenance, ["-v","apply_retention=true","-v","expected_database=unrelated_test"]));
  assert.throws(() => query(`DELETE FROM campus_point_events WHERE id=${award}`), /append-only/);
  // A normal application role must still meet the original append-only guards, even with ordinary row grants.
  query("GRANT SELECT,DELETE ON fee_ledger_entries TO txqa_runtime");
  assert.throws(() => query(`SET ROLE txqa_runtime; DELETE FROM fee_ledger_entries WHERE document_id=${oldBill}`), /append-only/);
  assert.equal(list("fee_settlement_events"), "4");
  assert.throws(() => query(`DELETE FROM fee_settlement_events WHERE document_id=${oldBill}`), /append-only/);
  assert.throws(() => query("UPDATE fee_settlement_events SET actor_membership_id=actor_membership_id"), /append-only/);
  assert.throws(() => query("TRUNCATE fee_settlement_events"), /append-only/);
  assert.deepEqual(snapshot(), before);

  query(maintenance, apply);
  assert.equal(list("growth_trail_notes",`id=${oldNote}`), "0");
  assert.equal(list("growth_trail_notes"), "2");
  assert.equal(list("growth_trail_comments",`note_id=${retainedNote}`), "2", "keep old siblings of recent replies");
  assert.equal(list("growth_trail_media"), "2", "keep a shared active note's attachment and a fresh upload");
  assert.equal(list("supply_requests","status='CANCELLED'"), "0");
  assert.equal(list("supply_requests","status='DRAFT'"), "1");
  assert.equal(list("fee_documents",`id=${oldBill}`), "0");
  assert.equal(list("fee_documents"), "7");
  assert.equal(list("fee_documents", `id=${correctedBill}`), "1", "a corrected payment no longer settles the expired bill");
  assert.equal(list("fee_settlement_events", `document_id=${oldBill}`), "0");
  assert.equal(list("fee_settlement_events", `document_id=${freshBill}`), "1");
  assert.equal(list("fee_settlement_events", `document_id=${correctedBill}`), "2");
  assert.equal(list("fee_documents",`id IN (${expiredSettled},${expiredAvailable})`), "0");
  assert.equal(list("fee_documents",`id=${expiredUnpaid}`), "1", "expiry alone cannot settle a billed amount");
  assert.equal(list("staff_library_items",`id IN (${expiredStarred},${expiredUnstarred})`), "0");
  assert.equal(list("staff_library_activity",`item_id IN (${expiredStarred},${expiredUnstarred})`), "0");
  assert.equal(list("staff_library_items",`id IN (${activeStarred},${recentUsage})`), "2");
  assert.equal(list("staff_library_activity",`item_id IN (${activeStarred},${recentUsage})`), "2");
  assert.equal(list("fee_ledger_entries",`document_id=${oldBill}`), "0");
  assert.equal(list("campus_point_events"), "1");
  assert.equal(list("campus_point_event_corrections"), "0");
  assert.equal(roleTotals(), "7|4");
  assert.equal(total(), "7|4");
  assert.equal(list("notices",`id=${retiredNotice}`), "0");
  assert.equal(list("notices",`id=${recentlyDelivered}`), "1");
  assert.equal(list("operational_message_events",`entity_id=${retiredNotice}`), "0");
  assert.equal(list("operational_message_events",`entity_id=${recentlyDelivered}`), "1");
  assert.equal(list("binding_applications",`id=${oldBinding}`), "1");
  assert.equal(list("guardian_relationships","status='ACTIVE'"), "1");
  assert.equal(list("operational_message_events",`entity_id=${oldBinding}`), "0");
  assert.equal(list("students"), "1");
  assert.equal(list("memberships"), "1");
  const after = snapshot();
  assert.equal(query(maintenance).trim(), "");
  query(maintenance, apply);
  assert.deepEqual(snapshot(), after, "repeat runs must not change balances or retained rows");
  testPublicationRetention({query, maintenance, apply, tenant, campus, student, staff, parent, id, aged});
  console.log("PASS synthetic retention: preview, expiry, open cases, fee ledgers, corrected points, current acknowledgments, publication snapshots, shared media and repeated runs");
}

// Exercise live audiences, versioned receipts and shared photographs after both clocks have elapsed.
function testPublicationRetention({
  query,
  maintenance,
  apply,
  tenant,
  campus,
  student,
  staff,
  parent,
  id,
  aged,
}) {
  const relationship =
    "'" + query("SELECT id FROM guardian_relationships WHERE guardian_user_id=" + parent) + "'";
  const otherStudent = id(),
    otherParent = id(),
    otherApplication = id(),
    otherRelation = id();
  query(`UPDATE guardian_relationships SET version=2,updated_at=${aged(8)}
    WHERE tenant_id=${tenant} AND campus_id=${campus} AND id=${relationship}`);
  query(`INSERT INTO campus_classes(tenant_id,campus_id,class_ref) VALUES(${tenant},${campus},'模拟乙班');
    INSERT INTO students(tenant_id,campus_id,id,class_ref,status,display_ref)
      VALUES(${tenant},${campus},${otherStudent},'模拟乙班','ACTIVE','模拟学生乙');
    INSERT INTO users(id,status) VALUES(${otherParent},'ACTIVE');
    INSERT INTO binding_applications(tenant_id,campus_id,id,applicant_user_id,onboarding_scope_ref,student_candidate_ref,status,version,reviewed_by_membership_id,reviewed_at,created_at,updated_at)
      VALUES(${tenant},${campus},${otherApplication},${otherParent},${id()},${otherStudent},'APPROVED',1,${staff},${aged(10)},${aged(10)},${aged(10)});
    INSERT INTO guardian_relationships(tenant_id,campus_id,id,binding_application_id,guardian_user_id,student_id,status,version,approved_by_membership_id,approved_at,updated_at)
      VALUES(${tenant},${campus},${otherRelation},${otherApplication},${otherParent},${otherStudent},'ACTIVE',1,${staff},${aged(10)},${aged(10)});`);
  for (const guardian of [parent, otherParent]) {
    const member = id();
    query(`INSERT INTO memberships(tenant_id,id,user_id,status,role,updated_at)
      VALUES(${tenant},${member},${guardian},'ACTIVE','GUARDIAN',now());
      INSERT INTO membership_campuses(tenant_id,campus_id,membership_id) VALUES(${tenant},${campus},${member});`);
  }
  const present = (table, where) =>
    Number(
      query(`SELECT count(*) FROM ${table}
    WHERE tenant_id=${tenant} AND campus_id=${campus} AND ${where}`),
    );
  const notice = (status, cls, receipt, version = 2, age = 9) => {
    const n = id(),
      revoked = status === "REVOKED";
    query(`INSERT INTO notices(tenant_id,campus_id,id,template_code,target,class_ref,status,published,version,
      created_by_membership_id,published_at,revoked_at,created_at,updated_at)
      VALUES(${tenant},${campus},${n},'${cls ? "CLASS_ACTIVITY" : "INSTITUTION_ANNOUNCEMENT"}','${cls ? "CLASS" : "INSTITUTION"}',
      ${cls ? "'" + cls + "'" : "NULL"},'${status}',${!revoked},2,${staff},${aged(10)},${revoked ? aged(9) : "NULL"},${aged(10)},${aged(9)});
      UPDATE operational_message_events SET occurred_at=${aged(9)} WHERE source='NOTICE' AND entity_id=${n};`);
    if (receipt)
      query(`INSERT INTO notice_receipts(tenant_id,campus_id,notice_id,guardian_user_id,version,status,updated_at)
      VALUES(${tenant},${campus},${n},${parent},${version},'${receipt}',${aged(age)})`);
    return n;
  };
  const noticeCases = [
    [notice("PUBLISHED", "模拟班", null), 1],
    [notice("PUBLISHED", "模拟班", "READ"), 1],
    [notice("PUBLISHED", "模拟班", "ACKNOWLEDGED", 1), 1],
    [notice("PUBLISHED", "模拟班", "ACKNOWLEDGED"), 0],
    [notice("PUBLISHED", "模拟班", "ACKNOWLEDGED", 2, 1), 1],
    [notice("PUBLISHED", null, "ACKNOWLEDGED"), 1],
    [notice("PUBLISHED", "模拟空班", null), 1],
    [notice("REVOKED", null, null), 0],
  ];
  // The same family acknowledged a notice with the same ID and version in a different campus.
  const formerCampus = id();
  const sameNotice = noticeCases[0][0];
  query(`INSERT INTO campuses(tenant_id,id,name,status) VALUES(${tenant},${formerCampus},'模拟历史校区','ACTIVE');
    INSERT INTO membership_campuses(tenant_id,campus_id,membership_id) VALUES(${tenant},${formerCampus},${staff});
    INSERT INTO notices(tenant_id,campus_id,id,template_code,target,status,published,version,created_by_membership_id,published_at,created_at,updated_at)
      VALUES(${tenant},${formerCampus},${sameNotice},'INSTITUTION_ANNOUNCEMENT','INSTITUTION','PUBLISHED',true,2,${staff},${aged(10)},${aged(10)},${aged(9)});
    INSERT INTO notice_receipts(tenant_id,campus_id,notice_id,guardian_user_id,version,status,updated_at)
      VALUES(${tenant},${formerCampus},${sameNotice},${parent},2,'ACKNOWLEDGED',${aged(9)});
    UPDATE operational_message_events SET occurred_at=${aged(9)} WHERE tenant_id=${tenant}
      AND campus_id=${formerCampus} AND source='NOTICE' AND entity_id=${sameNotice};`);
  const health = (status, receipt, receiptVersion = 2, receiptAge = 9, relationshipVersion = 2) => {
    const key = id(),
      published = status === "PUBLISHED";
    query(`INSERT INTO health_incidents(tenant_id,campus_id,id,student_id,guardian_relationship_id,guardian_user_id,
      guardian_relationship_version,observation_code,disposition_code,summary_code,status,published,version,
      created_by_membership_id,reviewed_by_membership_id,updated_by_membership_id,created_at,updated_at)
      VALUES(${tenant},${campus},${key},${student},${relationship},${parent},${relationshipVersion},'ROUTINE_OBSERVATION',
      'OBSERVATION_RECHECKED',${published ? "'FOLLOW_UP_COMPLETED'" : "NULL"},'${status}',${published},2,
      ${staff},${staff},${staff},${aged(10)},${aged(9)});
      UPDATE operational_message_events SET occurred_at=${aged(9)} WHERE source='HEALTH' AND entity_id=${key};`);
    if (receipt)
      query(`INSERT INTO health_incident_receipts(tenant_id,campus_id,incident_id,version,status,updated_at)
      VALUES(${tenant},${campus},${key},${receiptVersion},'${receipt}',${aged(receiptAge)})`);
    return key;
  };
  const unconfirmedHealth = health("PUBLISHED", null);
  const healthCases = [
    [unconfirmedHealth, 1],
    [health("PUBLISHED", "READ"), 1],
    [health("PUBLISHED", "ACKNOWLEDGED", 1), 1],
    [health("PUBLISHED", "ACKNOWLEDGED"), 0],
    [health("PUBLISHED", "ACKNOWLEDGED", 2, 1), 1],
    [health("PUBLISHED", null, 2, 9, 1), 0],
    [health("REVOKED", null), 0],
  ];
  const photo = id();
  query(`INSERT INTO campus_media_assets(tenant_id,campus_id,id,title,mime,size_bytes,checksum,encrypted_payload,state,
    uploaded_by_membership_id,confirmed_by_membership_id,confirmed_at,public_approved)
    VALUES(${tenant},${campus},${photo},'模拟图片','image/png',1,repeat('b',64),decode('01'||repeat('00',29),'hex'),
    'AVAILABLE',${staff},${staff},${aged(14)},true)`);
  const publications = [
    ["ACTIVITY", "UNPUBLISHED", 9, id(), 0],
    ["ACTIVITY", "UNPUBLISHED", 1, id(), 1],
    ["ACTIVITY", "PUBLISHED", 9, id(), 1],
    ["CAROUSEL", "UNPUBLISHED", 9, id(), 0],
  ];
  for (const [kind, status, age, key] of publications) {
    const activity = kind === "ACTIVITY",
      column = activity ? "activity_id" : "gallery_id",
      table = activity ? "campus_activities" : "campus_home_galleries";
    query(`INSERT INTO ${table}(tenant_id,campus_id,id,status,version,draft_json,published_json,published_version,
        ${activity ? "published_at," : ""}updated_by_membership_id,updated_at)
      VALUES(${tenant},${campus},${key},'${status}',3,'{}','${activity ? '{"title":"模拟活动"}' : '["模拟图片"]'}',2,
        ${activity ? aged(14) + "," : ""}${staff},${aged(age)});
      INSERT INTO campus_content_events(tenant_id,campus_id,id,kind,${column},actor_membership_id,record_version,action,public_snapshot,occurred_at)
        VALUES(${tenant},${campus},${id()},'${kind}',${key},${staff},2,'PUBLISHED','{"title":"模拟发布"}',${aged(14)});
      INSERT INTO campus_media_references(tenant_id,campus_id,id,asset_id,kind,usage,${column})
        VALUES(${tenant},${campus},${id()},${photo},'${kind}','DRAFT',${key});`);
    if (status === "UNPUBLISHED")
      query(`INSERT INTO campus_content_events(tenant_id,campus_id,id,kind,${column},actor_membership_id,record_version,action,occurred_at)
      VALUES(${tenant},${campus},${id()},'${kind}',${key},${staff},3,'UNPUBLISHED',${aged(age)})`);
  }

  // Two applications on one connection must preserve the same rows and leave no temporary objects behind.
  query(maintenance + "\n" + maintenance, apply);
  assert.equal(query(`SELECT count(*) FROM notices WHERE tenant_id=${tenant} AND campus_id=${formerCampus} AND id=${sameNotice}`),
    "0", "a receipt in the former campus closes only that campus's notice");
  for (const [n, count] of noticeCases)
    assert.equal(present("notices", "id=" + n), count, "notice and current audience");
  for (const [n, count] of healthCases)
    assert.equal(present("health_incidents", "id=" + n), count, "health and current relationship");
  for (const [kind, , , key, count] of publications) {
    const col = kind === "ACTIVITY" ? "activity_id" : "gallery_id";
    assert.equal(
      present(kind === "ACTIVITY" ? "campus_activities" : "campus_home_galleries", "id=" + key),
      count,
      "publication",
    );
    assert.equal(
      present("campus_content_events", col + "=" + key + " AND public_snapshot IS NOT NULL"),
      count,
      "public snapshot",
    );
    assert.equal(
      present("campus_media_references", col + "=" + key),
      count,
      "owned photograph link",
    );
  }
  assert.equal(
    present("campus_media_assets", "id=" + photo),
    1,
    "shared photograph remains available",
  );
  query(`UPDATE guardian_relationships SET status='RELEASED',version=3,released_at=${aged(1)},updated_at=${aged(8)}
    WHERE tenant_id=${tenant} AND campus_id=${campus} AND id=${relationship}`);
  query(maintenance, apply);
  assert.equal(
    present("health_incidents", "id=" + unconfirmedHealth),
    1,
    "recently ended relationship",
  );
  query(`UPDATE guardian_relationships SET released_at=${aged(8)},updated_at=${aged(8)}
    WHERE tenant_id=${tenant} AND campus_id=${campus} AND id=${relationship}`);
  query(maintenance, apply);
  assert.equal(
    present("health_incidents", "id=" + unconfirmedHealth),
    0,
    "expired former relationship",
  );
}
