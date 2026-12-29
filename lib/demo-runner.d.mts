export const DEMO_RUNNER_VERSION:string;
export type DemoCredential={email:string,password:string};
export type DemoConfig={url?:string,key?:string,expectedRef?:string,creds:DemoCredential[]};
export function validateDemoConfig(config:DemoConfig):void;
export function runDemoPersonas(config:DemoConfig&{proposalsOnly?:boolean,persistNotes?:boolean,testDayIndex?:string,onAction?:(entry:Record<string,unknown>)=>void}):Promise<{version:string,utcDay:string,completed:number,failures:Array<{persona:number,stage:string,code?:string}>,cohorts:Record<string,unknown>,reports:Array<{persona:number,cohort:string,actions:Record<string,number>,outcome:string,note:string}>}>;
