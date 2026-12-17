export const CATEGORIES = ["Art","Business","Computing","Family","Government","Integrity","Life","Personally","Philosophy","Relationships","Spirituality","Trust"] as const;
export const INTERROGATIVES = ["Who","What","Where","When","How","Why"] as const;
export const INQUIRY_CONDITIONS = ["Invalid Erotetic Inference","Complex Question","Red Herring / Derailment"] as const;
export function graphTarget(question: Pick<Question,"relatedTo"|"inquiryCondition">): string|null {
  return question.inquiryCondition ? null : question.relatedTo;
}
export type Question = {id:string;question:string;answer:string;author:string;category:string;interrogative:string;relativeDirection:string;valueScore:string;actionValueRating:string;actionValueScore:string;relatedTo:string|null;inquiryCondition:string;createdAt:string;responses:ResponseEntry[]};
export type ResponseEntry = {id:string;questionId:string;author:string;body:string;relativeConnection:string;createdAt:string};
export const emptyForm = {question:"",answer:"",author:"",category:"Life",interrogative:"",relativeDirection:"",valueScore:"",actionValueRating:"",actionValueScore:"",relatedTo:"",inquiryCondition:""};
