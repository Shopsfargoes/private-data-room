do $$
declare
  room uuid;
  section uuid;
  s record;
  k record;
  sub text;
begin
  select id into room from public.data_rooms order by created_at limit 1;
  if room is null then raise exception 'Create a data room first'; end if;

  for s in select * from jsonb_to_recordset($json$[
    {"code":"04","title":"Valuation, Quality of Earnings & Adjusted EBITDA","subs":[
      "Historical valuations","Reported EBITDA calculations","Adjusted EBITDA bridge",
      "Add-back supporting documentation","Executive compensation normalization",
      "Related-party expense normalization","Independent quality of earnings reports",
      "Comparable transaction analysis","Enterprise-to-equity value bridge",
      "Valuation sensitivity models","Sustainable earnings improvement plan"]},
    {"code":"05","title":"Working Capital, Debt & Cash Management","subs":[
      "Monthly working capital schedules","Accounts receivable aging","Accounts payable aging",
      "Cash and bank balances","Debt schedules and loan agreements",
      "Accrued payroll and PTO liabilities","Tax and other accrued liabilities",
      "Normalized working capital analysis","Capital expenditure history",
      "Cash flow forecasts","Potential debt-like transaction adjustments"]},
    {"code":"07","title":"Payer Contracts & Reimbursement","subs":[
      "Ohio Medicaid provider enrollment","Managed care organization contracts",
      "Fee schedules by payer and service code","Historical reimbursement changes",
      "Payer concentration analysis","Prior authorization requirements",
      "Credentialing and recredentialing","Change-of-ownership provisions"]},
    {"code":"08","title":"Tax & Related-Party Transactions","subs":[
      "Federal and state tax returns","C-corporation conversion documentation",
      "Transformations Global Management PR corporate documents",
      "Intercompany management services agreements","Transfer-pricing analysis",
      "Management fee calculations and invoices","Executive compensation and distributions",
      "Corporate Act 60 documentation relevant to the transaction",
      "Tax compliance and professional opinions","Related-party transaction register",
      "Post-acquisition management cost analysis"]},
    {"code":"09","title":"Regulatory Compliance, Licensing & Accreditation","subs":[
      "CARF accreditation — September 2024","CARF 2027 survey preparation",
      "Internal mock survey results","Ohio behavioral health certifications and licenses",
      "Medicaid compliance reviews","Internal and external clinical audits",
      "Corrective action plans and closure evidence","Compliance investigations and disclosures",
      "Exclusion screening and credentialing","HIPAA and confidentiality compliance",
      "Billing and documentation compliance","Regulatory correspondence",
      "Compliance risk register"]},
    {"code":"14","title":"Leadership, Succession & Founder Independence","subs":[
      "Corporate organizational chart","Executive leadership biographies",
      "Core Four leadership profiles","Leadership job descriptions",
      "Delegation of authority matrix","Emergency succession plan","Long-term succession plan",
      "January 2027 founder independence test","February 2027 founder independence test",
      "Leadership performance scorecards","Key employee retention strategy",
      "Post-acquisition management transition plan"]},
    {"code":"23","title":"Transaction & Exit Preparation","subs":[
      "Confidential shareholder exit objectives","Transaction readiness master tracker",
      "Sell-side advisor and investment banker evaluations",
      "Private equity and strategic buyer analysis","ESOP feasibility analysis",
      "Transaction structure alternatives","Estimated net shareholder proceeds",
      "Mock due diligence findings","Risk remediation tracker",
      "Buyer questions and responses","Disclosure schedules",
      "Letters of intent and offer comparisons",
      "Transaction approvals and closing requirements"]}
  ]$json$) as x(code text, title text, subs jsonb)
  loop
    sub := s.code || ' — ' || s.title;
    select id into section from public.folders
      where data_room_id = room and parent_id is null and name = sub limit 1;
    if section is null then
      insert into public.folders (data_room_id, name, sort_order)
      values (room, sub, s.code::int) returning id into section;
    end if;

    for k in select value, ordinality from jsonb_array_elements_text(s.subs) with ordinality
    loop
      sub := s.code || '.' || lpad(k.ordinality::text, 2, '0') || ' ' || k.value;
      insert into public.folders (data_room_id, parent_id, name, sort_order)
      select room, section, sub, k.ordinality
      where not exists (select 1 from public.folders
        where parent_id = section and name = sub);
    end loop;
  end loop;
end $$;