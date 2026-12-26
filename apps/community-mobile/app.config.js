// Unpublished auth candidate must never share the development identifier or masquerade as a store release.
module.exports=({config})=>{
  const stage=process.env.EXPO_PUBLIC_SPEAKOUT_STAGE_AUTH==="1";
  const prod=process.env.EXPO_PUBLIC_SPEAKOUT_PRODUCTION_AUTH==="1";
  const profile=process.env.SPEAKOUT_BUILD_PROFILE||"development";
  if(stage&&prod)throw new Error("Staging and production authentication may not coexist.");
  if(profile==="development"&&!prod)return config;
  if(profile!=="production-candidate"||!prod||stage)throw new Error("Production auth requires the explicit unpublished production-candidate profile.");
  return {...config,name:"SpeakOut Community (Release Candidate)",slug:"speakout-community-candidate",scheme:"speakout-community-candidate",
    ios:{...config.ios,bundleIdentifier:"org.speakoutmentalhealth.community.candidate"},
    android:{...config.android,package:"org.speakoutmentalhealth.community.candidate",allowBackup:false}};
};
