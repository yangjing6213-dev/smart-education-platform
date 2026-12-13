import { SiteBreadcrumb } from "./site-header";
import { ContactIntent } from "./contact-intent";
import { questions } from "./visitor-editorial";

export function ContactInformationPage() {
  return (
    <main id="main-content" className="visitor-main public-vertical-main visitor-contact-main" aria-labelledby="contact-page-heading">
      <SiteBreadcrumb current="联系我们" />
      <section className="public-vertical-hero banner-hero banner-contact" aria-labelledby="contact-page-heading">
        <div><h1 id="contact-page-heading">想进一步了解同芯？</h1><p>在下方留下联系方式和想咨询的问题。</p></div>
        <img src="/assets/tongxin/bye.webp" alt="" width={760} height={507} />
      </section>
      <section id="contact-intent" className="public-vertical-section" aria-labelledby="contact-intent-heading">
        <h2 id="contact-intent-heading">预约咨询</h2>
        <noscript>请启用浏览器的 JavaScript 后提交预约咨询。</noscript>
        <ContactIntent />
      </section>
      <section id="faq" className="public-vertical-section" aria-labelledby="contact-faq-heading">
        <h2 id="contact-faq-heading">常见问题</h2>
        <div className="contact-faq-list">
          {questions.map(([question, answer]) => (
            <details key={question} className="contact-faq-item" open>
              <summary><span>{question}</span></summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}

export function TermsInformationPage() {
  return (
    <main id="main-content" className="visitor-main public-vertical-main" aria-labelledby="terms-heading">
      <SiteBreadcrumb current="合规条款" />
      <section className="public-vertical-hero" aria-labelledby="terms-heading">
        <h1 id="terms-heading">合规条款</h1>
      </section>
      <section id="font-license" className="public-vertical-section" aria-labelledby="font-license-heading">
        <h2 id="font-license-heading">字体与版权</h2>
        <p>本网站优先使用设备上的微软雅黑，备用字体包括 OPPO Sans 4.0，版权归 OPPO 广东移动通信有限公司所有。</p>
        <a className="text-link" href="/fonts/OPPO Sans 4.0 License Notice.txt">字体许可说明</a>
      </section>
      <section className="public-vertical-section" aria-labelledby="contact-information-heading">
        <h2 id="contact-information-heading">咨询信息用途</h2>
        <p>提交咨询时，你填写的联系人、手机号和咨询方向会发送给同芯学园的授权管理员，用于本次咨询联系。请在提交前勾选同意联系方式用途。</p>
        <a className="text-link" href="/web/visitor/contact">联系同芯学园</a>
      </section>
    </main>
  );
}
