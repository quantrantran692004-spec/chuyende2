import {SchoolForm} from "./SchoolForm";
type Props={itemId:string;label:string}&({courseId:string;kind:"assignments"|"class_sessions"|"enrollments"}|{courseId?:never;kind:"rooms"|"subjects"|"notifications"});
export function Remove({courseId,itemId,kind,label}:Props){
 return <SchoolForm compact action={courseId?"removeFromClass":"removeItem"} label={label}>
  <input type="hidden" name="kind" value={kind}/><input type="hidden" name="itemId" value={itemId}/>
  {courseId&&<input type="hidden" name="courseId" value={courseId}/>}
 </SchoolForm>
}
