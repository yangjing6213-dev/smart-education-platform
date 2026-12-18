import { SiteBreadcrumb } from "./site-header";
import Link from "next/link";
import { Suspense } from "react";
import { readCampuses } from "./public-campus-content";
import { ServiceFacts } from "./campus-choice";
import { ContactIntent } from "./contact-intent";

export function ContactInformationPage() {
  return (
    <main id="main-content" className="visitor-main public-vertical-main visitor-contact-main" aria-labelledby="contact-page-heading">
      <SiteBreadcrumb current="联系我们" />
      <section className="public-vertical-hero banner-hero banner-contact" aria-labelledby="contact-page-heading">
        <div><h1 id="contact-page-heading">想进一步了解同芯？</h1><p>留下联系方式，请老师回电。来访时间由校区另行确认。</p></div>
        <img src="/assets/tongxin/bye.webp" alt="" width={760} height={507} />
      </section>
      <Suspense fallback={<p role="status" id="contact-intent">正在读取校区和咨询表…</p>}>
        <ContactDetails />
      </Suspense>
    </main>
  );
}

async function ContactDetails() {
  const { names: campusNames, introductions } = await readCampuses(true);
  const questions = [
    ["有哪些校区可以咨询？", campusNames.length
      ? `可选择${campusNames.join("、")}。不确定选哪所时，选择“还不确定”，回电时再和老师核对。`
      : "先选择“还不确定”，回电时告诉老师希望就近的区域，再确认可选校区。"],
    ["托管时段怎么选？", "选择“课后托管”，回电时说明需要午间、放学后还是更晚的照看，请老师确认可接年级和接送时间。"],
    ["费用怎么算？", "选择“费用咨询”，请老师按所需时段说明收费周期、餐费和接送费是否包含在内，以及请假时的退费规则。"],
    ["校区提供哪些餐食？", "供餐安排请向意向校区确认。可在回电时了解当天有哪些餐次、在哪里查看菜单。"],
    ["临时请假怎么办？", "已绑定孩子的家长登录后，在请假页面核对孩子和日期，提交后查看老师的处理结果。临近接送时间请同时联系负责老师。"],
    ["接送地点和交接方式怎么确认？", "回电时请老师确认接送范围、集合地点和交接方式。需要临时换人接孩子时，请提前联系校区核验。"],
  ] as const;
  return (
    <>
      <section id="contact-intent" className="public-vertical-section" aria-labelledby="contact-intent-heading">
        <h2 id="contact-intent-heading">咨询托管服务</h2>
        <noscript>请启用浏览器的 JavaScript 后提交回电申请。</noscript>
        <ContactIntent campusNames={campusNames} introductions={introductions} />
      </section>
      <section id="faq" className="public-vertical-section" aria-labelledby="contact-faq-heading">
        <h2 id="contact-faq-heading">常见问题</h2>
        <div className="contact-faq-list">
          {questions.map(([question, answer]) => (
            <details key={question} className="contact-faq-item">
              <summary><span>{question}</span></summary>
              <p>{answer}</p>
              {question === "费用怎么算？" && introductions.filter(item => item.service).map(item =>
                <div key={item.id}><strong>{item.name}</strong><ServiceFacts item={item} /></div>)}
            </details>
          ))}
        </div>
      </section>
    </>
  );
}

export function TermsInformationPage() {
  return (
    <main id="main-content" className="visitor-main public-vertical-main" aria-labelledby="terms-heading">
      <SiteBreadcrumb current="合规条款" />
      <section className="public-vertical-hero" aria-labelledby="terms-heading">
        <h1 id="terms-heading">合规条款</h1>
      </section>
      <section id="privacy" className="public-vertical-section" aria-labelledby="contact-information-heading">
        <h2 id="contact-information-heading">隐私与个人信息保护</h2>
        <p>你勾选同意并提交后，同芯学园的授权管理员会收到你的称呼、手机号，以及选填的意向校区和咨询方向，用于安排回电并跟进本次咨询。请勿填写孩子的姓名、健康情况等个人信息。</p>
        <h3>咨询信息保存多久？</h3>
        <p>咨询记录会保存在学园的回访名单中。具体保存期限尚未公布，提交前可向校区核实。咨询结束后也可以申请删除记录。</p>
        <h3>如何查看、更正、删除资料或撤回同意？</h3>
        <p>可在回电时直接向老师提出申请，说明需要处理的咨询记录和要求。还未接到回电时，可在咨询表中选择“其他”，填写原咨询手机号，接听回电时说明申请。请通过校区指定渠道核实身份，无需在表单中填写证件号码。</p>
        <Link className="text-link" href="/web/visitor/contact#contact-intent">返回咨询表</Link>
      </section>
      <section id="font-license" className="public-vertical-section" aria-labelledby="font-license-heading">
        <h2 id="font-license-heading">字体与版权</h2>
        <p>本网站优先使用设备上的微软雅黑，备用字体包括 OPPO Sans 4.0，版权归 OPPO 广东移动通信有限公司所有。</p>
        <a className="text-link" href="/fonts/OPPO Sans 4.0 License Notice.txt">字体许可说明</a>
      </section>
    </main>
  );
}
