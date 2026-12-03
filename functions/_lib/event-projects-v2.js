const invalid=message=>Object.assign(Error(message),{status:400});
export function uuid(v){if(typeof v!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))throw invalid("Invalid record ID");return v;}
function name(v){if(typeof v!=="string"||!v.trim()||v.trim().length>120||/[\x00-\x1f]/.test(v))throw invalid("Enter a valid event name");return v.trim();}
function notes(v){if(typeof v!=="string"||v.length>4000)throw invalid("Notes must be at most 4,000 characters");return v;}
function date(v){if(v===null||v===""||v===undefined)return null;if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw invalid("Invalid calendar date");return v;}
export function parseProject(v){
 if(!v||typeof v!=="object")throw invalid("Invalid project");
 return {name:name(v.name),event_date:date(v.event_date),due_on:date(v.due_on),customer_id:v.customer_id?uuid(v.customer_id):null,booking_id:v.booking_id?uuid(v.booking_id):null,notes:notes(v.notes??"")};
}
const transitions={draft:["shooting","production"],shooting:["production"],production:["delivered"],delivered:[]};
export function projectChange(current,body){
 if(body.action==="archive"&&current.lifecycle!=="archived")return {lifecycle:"archived",previous_lifecycle:current.lifecycle};
 if(body.action==="restore"&&current.lifecycle==="archived"&&Object.hasOwn(transitions,current.previous_lifecycle))return {lifecycle:current.previous_lifecycle,previous_lifecycle:null};
 if(current.lifecycle==="archived")throw invalid("Restore the project before editing");
 if(body.action==="transition"&&transitions[current.lifecycle]?.includes(body.lifecycle))return {lifecycle:body.lifecycle};
 if(body.action==="edit"){
  const patch={};
  if(Object.hasOwn(body,"name"))patch.name=name(body.name);
  if(Object.hasOwn(body,"notes"))patch.notes=notes(body.notes);
  if(Object.hasOwn(body,"event_date"))patch.event_date=date(body.event_date);
  if(Object.hasOwn(body,"due_on"))patch.due_on=date(body.due_on);
  if(!Object.keys(patch).length)throw invalid("No editable fields supplied");
  return patch;
 }
 throw invalid("Invalid project action or lifecycle transition");
}
export function projectPage(params){
 const n=Number(params.get("limit")||50);
 if(!Number.isSafeInteger(n)||n<1||n>100)throw invalid("Page size must be 1–100");
 const at=params.get("before"),id=params.get("before_id");
 if(!at&&!id)return {limit:n,cursor:null};
 if(!at||!id||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/.test(at)||!Number.isFinite(Date.parse(at)))throw invalid("Invalid page cursor");
 return {limit:n,cursor:{at,id:uuid(id)}};
}
