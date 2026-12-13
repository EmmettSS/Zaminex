import { describe, expect, it } from "vitest";
import { listingTermsSchema, type DealTypeCatalogItem } from "./supplyDomain";

describe("own-version listing terms", () => {
  const oldSchema = { fields: [{ key:"old", label:"قدیمی", type:"text" as const, required:true, usage:"listing" as const }, { key:"final", label:"نهایی", type:"text" as const, required:true, usage:"final" as const }] };
  const newSchema = { fields: [{ key:"new", label:"جدید", type:"text" as const, required:true }] };
  const deal = { id:1, name:"sale", display_name:"فروش", family:"SALE", is_active:true, published_version:{id:2,version_number:2,family:"SALE",terms_schema:newSchema}, published_versions:[{id:1,version_number:1,family:"SALE",terms_schema:oldSchema},{id:2,version_number:2,family:"SALE",terms_schema:newSchema}] } as DealTypeCatalogItem;
  it("loads selected historical published version rather than latest", () => {
    expect(listingTermsSchema(deal, 1)?.fields.map(field=>field.key)).toEqual(["old"]);
  });
  it("does not silently use latest when a requested version is missing", () => {
    expect(listingTermsSchema(deal, 99)).toBeNull();
  });
  it("uses the file snapshot during editing even when catalog has newer version", () => {
    expect(listingTermsSchema(deal, 1, oldSchema)?.fields.map(field=>field.key)).toEqual(["old"]);
  });
});

import { validateContractTerms } from "./commercialDomain";
it("validates option values and calendar dates in final conditions", () => {
  const schema = {fields:[{key:"method",label:"روش پرداخت",type:"select" as const,required:true,options:[{value:"cash",label:"نقدی"}]},{key:"delivery",label:"تحویل",type:"date" as const,required:true}]};
  expect(validateContractTerms(schema,{method:"invalid",delivery:"2026-02-31"}).valid).toBe(false);
  expect(validateContractTerms(schema,{method:"cash",delivery:"2026-02-28"}).valid).toBe(true);
});
import { isMoneyField, serializeTermValues, displayTermValue } from "../components/VersionedTermsFields";
it("preserves decimal toman and integers larger than JavaScript safe precision",()=> {
  const decimal={key:"fee",label:"مبلغ",type:"decimal" as const,unit:"تومان",required:false};
  const integer={key:"large",label:"مبلغ بزرگ",type:"integer" as const,unit:"تومان",required:false};
  expect(isMoneyField(decimal)).toBe(false);
  expect(serializeTermValues([decimal,integer],{fee:"12.75",large:"9007199254740993"})).toEqual({fee:"12.75",large:"9007199254740993"});
  expect(displayTermValue(integer,"9007199254740993")).toBe("۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳ تومان");
});
