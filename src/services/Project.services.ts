import {projectRepository} from '../repositories/Project.repository';
import { ProjectDTO } from '../types/project';
import { AppError } from '../utils/AppError';

export const projectServices = {
    async createProject(data:ProjectDTO){
        const project = await projectRepository.create(data);
        return project;
    },
    async getProjectById(id:string){
        const project = await projectRepository.findById(id);
        if(!project) throw new AppError(404, 'Project not found');
        return project;
    },
    async getAllProject(){
        const projects = await projectRepository.getAllProjects();
        if(!projects) throw new AppError(400, 'Project do not exist.');
        return projects;
    },
    async updateProjectById(id:string ,data:Partial<ProjectDTO>){
        const project = await projectRepository.findById(id);
        if(!project) throw new AppError(404, 'Project not found');
        return projectRepository.update(id , data);
    },
    async deleteProjectById(id:string){
        const project = await projectRepository.findById(id);
        if(!project) throw new AppError(404, 'Project not found');
        return projectRepository.delete(id);
    }
}
