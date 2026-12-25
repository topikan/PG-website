#!/usr/bin/env bash
# На СЕРВЕРЕ САЙТА: подключить запасную почту (строку выдаёт deploy/mail-relay.sh на VPS) и отправить пробное письмо.
#   bash /opt/pg-site/app/deploy/mail-relay-connect.sh
set -euo pipefail
E=/etc/pg-site/mail.env
[ -f "$E" ] || { echo "Это не сервер сайта"; exit 1; }
read -rsp "Вставьте строку подключения (ввод не виден): " K; echo
read -rp "На какую почту отправить пробное письмо: " TO
K="$K" TO="$TO" node -e '
const https=require("https");let c;try{c=JSON.parse(Buffer.from(process.env.K.trim(),"base64").toString())}catch{}
if(!c||!c.h||!c.k||!c.c){console.log("Строка скопирована не целиком");process.exit(1)}
const ca="-----BEGIN CERTIFICATE-----\n"+c.c.match(/.{1,64}/g).join("\n")+"\n-----END CERTIFICATE-----\n";
const b=Buffer.from(JSON.stringify({to:process.env.TO.trim(),name:"Паль Городенский",subject:"Проверка запасной почты",text:"Запасная почта сайта работает.",html:"<p>Запасная почта сайта работает.</p>"}));
const q=https.request({host:c.h,port:c.p,method:"POST",path:"/",ca,checkServerIdentity:()=>undefined,agent:false,headers:{Authorization:"Bearer "+c.k,"Content-Type":"application/json","Content-Length":b.length}},r=>{let t="";r.on("data",x=>t+=x);r.on("end",()=>{if(r.statusCode===200){console.log("Письмо отправлено");process.exit(0)}console.log("Не отправлено:",r.statusCode,t);process.exit(1)})});
q.setTimeout(35000,()=>q.destroy(new Error("нет ответа, порт закрыт?")));q.on("error",e=>{console.log("Не отправлено:",e.message);process.exit(1)});q.end(b)' || { echo "Настройки сайта не тронуты."; exit 1; }
sed -i '/^MAIL_API2/d' "$E"
printf '\nMAIL_API2=relay\nMAIL_API2_KEY=%s\n' "$(printf '%s' "$K" | tr -d '[:space:]')" >> "$E"
systemctl restart pg-site; sleep 3; systemctl is-active -q pg-site && echo "Подключено, сайт работает."
