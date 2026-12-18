export const CATEGORIES = ["Art","Business","Computing","Family","Government","Integrity","Life","Personally","Philosophy","Relationships","Spirituality","Trust"] as const;
export const INTERROGATIVES = ["Who","What","Where","When","How","Why"] as const;
export const INQUIRY_CONDITIONS = ["Invalid Erotetic Inference","Complex Question","Red Herring / Derailment"] as const;
export function withholdsRelationship(assessment: string): boolean {
  return INQUIRY_CONDITIONS.some(condition=>condition===assessment);
}
export function graphTarget(question: Pick<Question,"relatedTo"|"inquiryCondition">): string|null {
  return withholdsRelationship(question.inquiryCondition) ? null : question.relatedTo;
}
export type Question = {id:string;question:string;answer:string;author:string;category:string;interrogative:string;relativeDirection:string;valueScore:string;actionValueRating:string;actionValueScore:string;relatedTo:string|null;inquiryCondition:string;createdAt:string;relatedQuestion:string|null;responseCount:number};
export type ResponseEntry = {id:string;questionId:string;author:string;body:string;relativeConnection:string;createdAt:string};
export type CollectionStats = {questions:number;responses:number;categories:Record<string,number>};
export const emptyForm = {question:"",answer:"",author:"",category:"Life",interrogative:"",relativeDirection:"",valueScore:"",actionValueRating:"",actionValueScore:"",relatedTo:"",inquiryCondition:""};
