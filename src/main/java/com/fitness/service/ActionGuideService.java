package com.fitness.service;

import com.fitness.dto.ActionGuideResponse;
import com.fitness.entity.ActionEntity;
import com.fitness.mapper.ActionMapper;
import com.fasterxml.jackson.databind.*;
import java.io.IOException;
import java.util.*;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

/** 人工中文要领在本地资源中维护；请求不访问第三方服务，也不在数据库存放图片。 */
@Service
public class ActionGuideService {
    private final ActionMapper actions;
    private final Map<String,JsonNode> guides=new HashMap<>();
    public ActionGuideService(ActionMapper actions,ObjectMapper json) throws IOException {
        this.actions=actions;
        try(var input=new ClassPathResource("catalog/actions.json").getInputStream()) {
            for(var entry:json.readTree(input)) guides.put(entry.path("key").asText(),entry);
        }
    }
    public ActionGuideResponse detail(Long id) {
        if(id==null || id<=0) throw new IllegalArgumentException("动作ID无效");
        var action=actions.selectById(id);
        if(action==null)return null;
        var guide=guides.get(action.getCatalogKey());
        if(guide==null)return new ActionGuideResponse(action,List.of(),"暂无详细要领，请向教练了解动作。",null);
        var steps=new ArrayList<String>();guide.path("steps").forEach(step->steps.add(step.asText()));
        return new ActionGuideResponse(action,steps,guide.path("tips").asText(),
            guide.path("demoImageId").isNull()?null:"/static/action-images/demos/"+action.getCatalogKey()+".jpg");
    }
}
