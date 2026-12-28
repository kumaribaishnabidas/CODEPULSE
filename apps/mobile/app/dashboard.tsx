import { View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';
const API=process.env.EXPO_PUBLIC_API_URL||'http://localhost:8000/api/v1';
export default function Dashboard() {
  const [name,setName]=useState(''),[loading,setLoading]=useState(true);
  useEffect(()=>{(async()=>{const token=await SecureStore.getItemAsync('cp_access');if(!token){router.replace('/login');return;}try{const r=await fetch(`${API}/auth/me`,{headers:{Authorization:`Bearer ${token}`}});if(!r.ok)throw new Error('expired');const u=await r.json();setName(u.full_name);}catch{await SecureStore.deleteItemAsync('cp_access');await SecureStore.deleteItemAsync('cp_refresh');router.replace('/login');}finally{setLoading(false);}})();},[]);
  async function signOut(){await SecureStore.deleteItemAsync('cp_access');await SecureStore.deleteItemAsync('cp_refresh');router.replace('/login');}
  return <View style={s.wrap}>{loading?<ActivityIndicator color="#65e0c1"/>:<><Text style={s.title}>Welcome, {name}</Text><Text style={s.copy}>Your workspace is ready. Connect GitHub to import real repository activity. Analytics will appear only after data sync.</Text><Pressable onPress={signOut} style={s.button}><Text style={s.btnText}>Sign out</Text></Pressable></>}</View>;
}
const s=StyleSheet.create({wrap:{flex:1,justifyContent:'center',padding:24,backgroundColor:'#080d18'},title:{fontSize:30,fontWeight:'800',color:'#fff'},copy:{fontSize:16,color:'#aab5ca',lineHeight:25,marginTop:14},button:{backgroundColor:'#65e0c1',padding:15,borderRadius:10,alignItems:'center',marginTop:28},btnText:{fontWeight:'800',color:'#07131b'}});
