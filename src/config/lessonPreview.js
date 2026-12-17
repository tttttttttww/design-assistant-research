// Preview data is generated from the current teaching configuration, not student records.
import { SESSIONS, INTERVENTION_ORIENTATION, NO_HISTORY_NOTE, NO_HISTORY_REASON_OPTIONS, aiVariantFor } from './researchConfig.js';
import { FORMS, publicForm } from './workshopAssessment.js';

const order = ['W2','W1','W3','W4','W5','W6','W7','W8','W9','W10','W11','W12'];
const publicSession = cfg => {
  if (!cfg) return null;
  const out = {...cfg};
  for (const key of ['research_role','phase','prompt_context','ai_public_context','source_course','source_note','questionnaire_slot','questionnaire_after_submit','require_questionnaire_before_task','candidate']) delete out[key];
  return out;
};
const emptyRecord = () => ({text_fields:{}, artifacts:{}, submitted_at:null});
function orientationFor(sid, variant) {
  const mode = variant === 'supported' ? 'supported' : 'control';
  const cfg = INTERVENTION_ORIENTATION[sid]?.[mode];
  if (!cfg) return null;
  const {key,title,intro,button,acknowledgements,reflection_activity,strategy_micro_lesson,practice_reason_required,neutral_design_note_required,neutral_label_1,neutral_label_2,previous_session_id} = cfg;
  return {mode,key,title,intro,button,acknowledgements:acknowledgements||[],reflection_activity,strategy_micro_lesson,practice_reason_required,neutral_design_note_required,neutral_label_1,neutral_label_2,previous_session_id,
    cards:cfg.dynamic_personal_queries?[]:cfg.cards||[],
    checks:(cfg.checks||[]).map(({id,question,options})=>({id,question,options})),
    personal_query_options:[],has_prior_history:false,
    no_history_note:cfg.no_history_note||NO_HISTORY_NOTE,no_history_reason_options:cfg.no_history_reason_options||NO_HISTORY_REASON_OPTIONS,
    saved_answers:{},completed:false,started_at:null,completed_at:null};
}
export function lessonPreviewData() {
  return {lessons:order.map((sid,index)=>{
    const s=SESSIONS.find(x=>x.id===sid&&!x.hidden_from_platform&&!x.archived);
    if(!s) throw Error('课次配置缺失：'+sid);
    const variants={};
    for(const condition of ['A','B']){
      const ai_variant=aiVariantFor({session:s,condition});
      const orientation=orientationFor(sid,ai_variant);
      variants[condition]={settings:{},participant:{participant_id:'预览学生',is_test:false},session:publicSession(s),session_locked:false,
        record:emptyRecord(),questionnaire:{},task_gate:'',learning_gate:orientation?'orientation':'',orientation,
        support_card:null,task_progress:s.task_flow?{completed_steps:[],ai_exchange_counts:{},steps:{}}:null,
        transfer_prior_exchange_count:0,artifact_versions:{},carry_artifact_versions:{},ai_variant,chat_session:null,chat_messages:[],
        carry_from:s.carry_from?{session:publicSession(SESSIONS.find(x=>x.id===s.carry_from)),record:emptyRecord()}:null};
    }
    return {id:sid,number:index+1,variants};
  }),forms:FORMS.map(f=>({...publicForm(f),saved:null,attempt_id:'initial'}))};
}
